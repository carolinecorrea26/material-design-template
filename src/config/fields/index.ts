import { activeFieldDefinitions } from "../../domain/fields";

/** Read the field installed for the current effective Site. */
export function getFieldDefinition(id: string) {
  return activeFieldDefinitions()?.get(id);
}
