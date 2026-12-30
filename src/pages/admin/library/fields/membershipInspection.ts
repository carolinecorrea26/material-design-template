import { resolveAssociationMembershipField } from '../../../../config/clientFields/getClientPageFields';
import { resolveAssociationSelection } from '../../../../data/associationSelection';
import type { EffectiveSite } from '../../../../domain/effectiveSite';
import type { FieldDefinition } from '../../../../domain/fields';
import type { PrototypeAssociationContext } from '../../../../domain/prototypeAssociationProjection';

export function effectiveMembershipQuestion(field: FieldDefinition, site: EffectiveSite, context: PrototypeAssociationContext) {
  const { selection, associations } = context;
  const resolution = resolveAssociationSelection({
    associationSelection: selection,
    hostingAssociationId: site.hostingAssociationKey,
  }, associations, selection?.mode === 'url-parameter' ? { urlAssociationId: associations[0]?.id } : undefined);
  return resolveAssociationMembershipField(field, { associationSelection: selection }, associations, resolution);
}
