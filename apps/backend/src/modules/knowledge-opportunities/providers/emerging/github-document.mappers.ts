import { createHash } from "node:crypto";
import type { z } from "zod";
import type {
  GithubDocumentLicense,
  GithubDocumentRequest,
} from "@baymax/contracts/knowledge-opportunities/session-research";
import type { githubFile } from "./github-document.validators.ts";

type GithubFile = z.infer<typeof githubFile>;
export function pinnedUrl(request: GithubDocumentRequest, path: string) {
  if (
    !/^(?:[A-Za-z0-9][A-Za-z0-9_.-]*\/)*[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(path)
  )
    throw new Error("Invalid source path");
  return (
    "https://github.com/" +
    request.repository +
    "/blob/" +
    request.commitSha +
    "/" +
    path
  );
}

export function verifyFile(
  data: GithubFile,
  request: GithubDocumentRequest,
  path: string,
) {
  if (data.path !== path || data.html_url !== pinnedUrl(request, path))
    throw new Error("GitHub returned an unpinned or different source location");
  const content = data.content.replace(/[\n\r]/g, "");
  if (
    content.length % 4 !== 0 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
      content,
    )
  )
    throw new Error("Invalid base64");
  const bytes = Buffer.from(content, "base64");
  if (
    bytes.length !== data.size ||
    bytes.toString("base64") !== content ||
    createHash("sha1")
      .update("blob " + bytes.length + "\0")
      .update(bytes)
      .digest("hex") !== data.sha
  )
    throw new Error("Git blob digest mismatch");
  const text = new TextDecoder("utf-8", {
    fatal: true,
    ignoreBOM: true,
  }).decode(bytes);
  if (text.includes("\0")) throw new Error("Binary source not accepted");
  return text;
}

export function selectedFragment(
  data: GithubFile,
  request: GithubDocumentRequest,
  license: GithubDocumentLicense,
) {
  if (request.expectedBlobSha && request.expectedBlobSha !== data.sha)
    throw new Error("Unexpected source blob");
  const text = verifyFile(data, request, request.path);
  return {
    text: selectTextFragment(text, request, license),
    blobSha: data.sha,
  };
}

export function selectTextFragment(
  text: string,
  request: GithubDocumentRequest,
  license: GithubDocumentLicense,
) {
  // Repository license alone is not sufficient for source files carrying
  // a different SPDX identifier. Fail conservatively on any conflict.
  for (const match of text.matchAll(
    /SPDX-License-Identifier\s*:\s*([^\r\n]+)/gi,
  ))
    if (
      match[1]
        ?.trim()
        .replace(/(?:\s*-->|\s*\*\/)$/, "")
        .trim() !== license
    )
      throw new Error("File-specific license differs");
  if (/^version https:\/\/git-lfs\.github\.com\/spec\/v1\r?\n/.test(text))
    throw new Error("Git LFS pointer is not documentation");
  const lines = (text.match(/[^\r\n]*(?:\r\n|\n|\r|$)/g) ?? []).filter(
    (line) => line.length > 0,
  );
  if (request.lastLine > lines.length)
    throw new Error("Line selection exceeds file");
  const selection = lines
    .slice(request.firstLine - 1, request.lastLine)
    .join("");
  if (!selection.trim() || selection.length > 8000)
    throw new Error("Source selection must contain at most 8000 characters");
  return selection;
}
