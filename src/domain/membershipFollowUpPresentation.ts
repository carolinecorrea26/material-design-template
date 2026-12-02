export type MembershipFollowUpRow = {
  fields?: string[];
  remaining?: true;
  columns?: string;
  requireAll?: true;
  whenVisible?: string;
  clearOnChange?: string[];
  notice?: { field: string; content: Record<string, string> };
};
export type MembershipFollowUpLayout = {
  whenAssigned: string[];
  title?: string;
  note?: string;
  rows: MembershipFollowUpRow[];
  clearOnMembershipChange?: Record<string, '' | false>;
};
export type MembershipFollowUpPresentation = { title: string; layouts: MembershipFollowUpLayout[] };

export function membershipFollowUpLayout(presentation: MembershipFollowUpPresentation, assignedFields: ReadonlySet<string>) {
  return presentation.layouts.find(layout => layout.whenAssigned.some(field => assignedFields.has(field)));
}

export function membershipFollowUpReferences(presentation: MembershipFollowUpPresentation) {
  const fields: string[] = [];
  const content = [presentation.title];
  for (const layout of presentation.layouts) {
    fields.push(...layout.whenAssigned, ...Object.keys(layout.clearOnMembershipChange ?? {}));
    if (layout.title) content.push(layout.title);
    if (layout.note) content.push(layout.note);
    for (const row of layout.rows) {
      fields.push(...row.fields ?? [], ...row.clearOnChange ?? []);
      if (row.whenVisible) fields.push(row.whenVisible);
      if (row.notice) {
        fields.push(row.notice.field);
        content.push(...Object.values(row.notice.content));
      }
    }
  }
  return { fields: new Set(fields), content: new Set(content) };
}
