import { activeFieldDefinitions } from "../../domain/fields";
import { legacyFieldCatalog } from "./legacyFieldCatalog";
import type { FieldDefinition, FieldId } from "./types";

/** Historical extraction and detached examples retain the original field
 * inventory. An installed projection always owns its field definitions. */
export const fieldCatalog = new Proxy(legacyFieldCatalog, {
  get(target, key, receiver) {
    const fields = activeFieldDefinitions();
    if (fields && typeof key === 'string') {
      const field = fields.get(key);
      if (field) return field;
      if (Object.hasOwn(target, key)) throw new Error(`Missing fresh-start field: ${key}`);
    }
    return Reflect.get(target, key, receiver);
  },
  ownKeys(target) { return activeFieldDefinitions() ? [...activeFieldDefinitions()!.keys()] : Reflect.ownKeys(target); },
  getOwnPropertyDescriptor(target, key) {
    const fields = activeFieldDefinitions();
    if (fields && typeof key === 'string' && fields.has(key)) return { configurable: true, enumerable: true, writable: false, value: fields.get(key) };
    return Reflect.getOwnPropertyDescriptor(target, key);
  },
}) as Record<FieldId, FieldDefinition>;
