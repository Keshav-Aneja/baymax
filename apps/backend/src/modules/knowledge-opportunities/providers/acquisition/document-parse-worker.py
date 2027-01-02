"""Offline parser protocol: only caller-supplied bytes; never retrieves a URL."""
import base64
import json
import os
import re
import resource
import socket
import sys
import tempfile

# Defense in depth. Deploy optional Python parsers in an offline sandbox with preinstalled dependencies.
def deny_network(*_args, **_kwargs):
    raise OSError("Network disabled for document worker")

socket.socket.connect = deny_network
socket.socket.connect_ex = deny_network
socket.create_connection = deny_network
socket.getaddrinfo = deny_network
os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TRANSFORMERS_OFFLINE"] = "1"

def normalize(value):
    return re.sub(r"\s+", " ", str(value or "").replace("\x00", "")).strip()

def add(blocks, kind, text, page=None):
    if not text or not normalize(text):
        return False
    if len(blocks) >= 500:
        return True
    normalized = normalize(text)
    item = {"kind": kind, "text": normalized[:12000], "ordinal": len(blocks)}
    if page is not None:
        item["page"] = page
    blocks.append(item)
    return len(normalized) > 12000

def parse_html(raw):
    from lxml import etree, html
    import trafilatura
    root = html.fromstring(raw, parser=html.HTMLParser(no_network=True, recover=True))
    structures = []
    limitations = []
    clipped = False
    for node in root.xpath("//script|//style|//noscript|//iframe|//object|//embed|//form|//nav|//footer"):
        node.drop_tree()
    for node in root.xpath("//table|//figure|//figcaption"):
        if node.getparent() is None or any(a.tag in ("table", "figure") for a in node.iterancestors()):
            continue
        kind = "table" if node.tag == "table" else ("figure" if node.tag == "figure" else "caption")
        limitations.append("tables-unverified" if kind == "table" else "figures-unverified")
        text = " ".join(node.xpath(".//figcaption//text()")) if kind == "figure" else node.text_content()
        clipped = add(structures, kind, text) or clipped
        node.drop_tree()
    extracted = trafilatura.extract(html.tostring(root, encoding="unicode"), output_format="xml", include_tables=False, include_comments=False, include_images=False, favor_precision=True)
    if not extracted:
        raise ValueError("Empty extraction")
    output = etree.fromstring(extracted.encode("utf-8"), etree.XMLParser(resolve_entities=False, no_network=True))
    blocks = []
    for node in output.xpath("//p|//head|//item"):
        if any(a.tag in ("p", "item") for a in node.iterancestors()):
            continue
        kind = "heading" if node.tag == "head" else "list" if node.tag == "item" else "paragraph"
        clipped = add(blocks, kind, " ".join(node.itertext())) or clipped
    for block in structures:
        clipped = add(blocks, block["kind"], block["text"]) or clipped
    if clipped:
        limitations.append("block-limit")
    return {"parser": "trafilatura", "blocks": blocks, "limitations": sorted(set(limitations)), "truncated": clipped}

def parse_docling(raw, artifacts):
    # No download, no remote service. Operator must provision and license model artifacts.
    if not artifacts or not os.path.isabs(artifacts) or not os.path.isdir(artifacts):
        raise ValueError("Pre-provisioned Docling artifacts required")
    from docling.datamodel.base_models import InputFormat
    from docling.datamodel.pipeline_options import PdfPipelineOptions
    from docling.document_converter import DocumentConverter, PdfFormatOption
    from docling_core.types.doc import TextItem, TableItem, PictureItem
    options = PdfPipelineOptions(artifacts_path=artifacts, enable_remote_services=False, do_ocr=False, do_table_structure=True)
    converter = DocumentConverter(allowed_formats=[InputFormat.PDF], format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=options)})
    blocks = []
    clipped = False
    limitations = ["tables-unverified", "figures-unverified", "ocr-unavailable"]
    with tempfile.TemporaryDirectory(prefix="baymax-pdf-") as folder:
        path = os.path.join(folder, "source.pdf")
        with open(path, "wb") as file:
            file.write(raw)
        result = converter.convert(path, max_num_pages=30, max_file_size=5_000_000)
        document = result.document
        for item, _level in document.iterate_items():
            pages = {int(prov.page_no) for prov in item.prov}
            # Do not invent page locations for multi-page or unlocated items.
            if len(pages) != 1 or not 1 <= next(iter(pages)) <= 30:
                clipped = True
                continue
            page = next(iter(pages))
            if isinstance(item, TableItem):
                clipped = add(blocks, "table", item.export_to_markdown(doc=document), page) or clipped
            elif isinstance(item, PictureItem):
                clipped = add(blocks, "figure", item.caption_text(doc=document), page) or clipped
            elif isinstance(item, TextItem):
                label = str(item.label)
                kind = "caption" if "caption" in label else "heading" if "section_header" in label or "title" in label else "paragraph"
                clipped = add(blocks, kind, item.text, page) or clipped
    if clipped:
        limitations.append("text-limit")
    return {"parser": "docling", "blocks": blocks, "limitations": sorted(set(limitations)), "truncated": clipped}

def main():
    try:
        payload = json.loads(sys.stdin.buffer.read(7_000_000))
        raw = base64.b64decode(payload["bytes"], validate=True)
        parser = payload["parser"]
        memory = (3072 if parser == "docling" else 512) * 1024 * 1024
        resource.setrlimit(resource.RLIMIT_AS, (memory, memory))
        seconds = 28 if parser == "docling" else 8
        resource.setrlimit(resource.RLIMIT_CPU, (seconds, seconds))
        resource.setrlimit(resource.RLIMIT_FSIZE, (6_000_000, 6_000_000))
        if parser == "trafilatura" and 0 < len(raw) <= 1_000_000:
            output = parse_html(raw)
        elif parser == "docling" and 0 < len(raw) <= 5_000_000 and raw.startswith(b"%PDF-"):
            output = parse_docling(raw, payload.get("artifacts"))
        else:
            raise ValueError("Unsupported parser or data")
        print(json.dumps(output, ensure_ascii=False))
    except Exception:
        # Raw document, paths, credentials and parser exceptions never leave the worker.
        sys.exit(1)

if __name__ == "__main__":
    main()
