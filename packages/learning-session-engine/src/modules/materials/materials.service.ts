import { Context, Effect, Layer } from "effect";
import {
  Material,
  type StoredMaterial,
} from "@baymax/contracts/learning-sessions";
import { LearningSessionStore } from "../../ports/repository.ts";
import { MaterialAuthority } from "../../ports/authority.ts";
import { attempt, now } from "../../shared/operation.ts";
import { invalid, conflict } from "../../shared/errors.ts";
import {
  materialError,
  materialStillValid,
  questionRevision,
} from "./material.policy.ts";

const makeMaterials = Effect.gen(function* () {
  const store = yield* LearningSessionStore,
    authority = yield* MaterialAuthority;
  return {
    add: (ownerId: string, raw: Material) =>
      Effect.gen(function* () {
        const material = Material.parse(raw);
        const prior = yield* attempt("materials.existing", () =>
          store.findMaterial(ownerId, material.id, material.revision),
        );
        if (prior) {
          if (JSON.stringify(prior.material) !== JSON.stringify(material))
            return yield* Effect.fail(
              conflict(
                "Material revision already exists with different contents",
              ),
            );
          return { id: material.id, revision: material.revision };
        }
        const inspection = yield* authority.inspect(ownerId, material),
          at = yield* now;
        const error = materialError(ownerId, material, inspection, at);
        if (error) return yield* Effect.fail(invalid(error));
        const value: StoredMaterial = {
          material,
          ownerId,
          questionRevision: questionRevision(inspection.question),
          createdAt: at,
        };
        yield* attempt("materials.save", () =>
          store.transaction(async (tx) => {
            const previous = await tx.findMaterial(
              ownerId,
              material.id,
              material.revision,
            );
            if (previous) {
              if (
                JSON.stringify(previous.material) !==
                  JSON.stringify(material) ||
                previous.questionRevision !== value.questionRevision
              )
                throw conflict("Concurrent reviewed revision changed");
              return;
            }
            await tx.saveMaterial(value);
          }),
        );
        return { id: material.id, revision: material.revision };
      }),
    approvedForPlan: (ownerId: string, planVersion: string) =>
      Effect.gen(function* () {
        const rows = yield* attempt("materials.plan", () =>
          store.materialsForPlan(ownerId, planVersion),
        );
        const at = yield* now;
        const unique = new Map<string, StoredMaterial>();
        for (const value of [...rows].sort(
          (a, b) =>
            b.createdAt.localeCompare(a.createdAt) ||
            b.material.revision.localeCompare(a.material.revision),
        )) {
          if (!unique.has(value.material.id))
            unique.set(value.material.id, value);
        }
        const checked = yield* Effect.forEach(
          [...unique.values()],
          (stored) =>
            Effect.gen(function* () {
              const inspected = yield* Effect.either(
                authority.inspect(ownerId, stored.material),
              );
              if (
                inspected._tag === "Left" &&
                inspected.left.kind === "StorageFailure"
              )
                return yield* Effect.fail(inspected.left);
              if (
                inspected._tag === "Left" ||
                !materialStillValid(stored, inspected.right, at)
              )
                return [];
              return [{ stored, inspection: inspected.right }];
            }),
          { concurrency: 2 },
        );
        return checked.flat();
      }),
  };
});
export class Materials extends Context.Tag("@baymax/LearningMaterials")<
  Materials,
  Effect.Effect.Success<typeof makeMaterials>
>() {
  static readonly layer = Layer.effect(this, makeMaterials);
}
