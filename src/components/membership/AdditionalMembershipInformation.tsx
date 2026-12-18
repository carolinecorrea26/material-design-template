import { Alert, Box } from "@mui/material";
import { Fragment, type ComponentProps } from "react";
import type { ApplicationFormValues } from "../../app/ApplicationFormContext";
import type { ClientConfig } from "../../config/clients/types";
import type { FieldDefinition } from "../../config/fields/types";
import FieldRenderer from "../forms/FieldRenderer";
import FieldGrid from "../layout/FieldGrid";
import SectionDivider from "../layout/SectionDivider";
import { clearFields, type MembershipSetValue } from "./membershipFieldReset";
import { requirementText } from "../../domain/requirementContent";
import type { MembershipFollowUpLayout, MembershipFollowUpPresentation, MembershipFollowUpRow } from "../../domain/membershipFollowUpPresentation";

type Props = Pick<ComponentProps<typeof FieldRenderer>, "control" | "errors"> & {
  fields: FieldDefinition[];
  client: ClientConfig;
  values: ApplicationFormValues;
  presentation: MembershipFollowUpPresentation;
  layout?: MembershipFollowUpLayout;
  content?: ReadonlyArray<{ key: string; value: unknown }>;
  setValue: MembershipSetValue;
  note?: string;
};

export default function AdditionalMembershipInformation({ fields, client, control, errors, values, presentation, layout, content, setValue, note }: Props) {
  if (!fields.length) return null;
  const visible = new Map(fields.map(field => [field.id, field]));
  const rows: MembershipFollowUpRow[] = layout?.rows ?? [{ remaining: true }];
  const placed = new Set(rows.flatMap(row => row.fields ?? []));
  const text = (key: string, variables?: Record<string, string>) => {
    const effective = content?.find(row => row.key === key)?.value;
    return typeof effective === 'string' ? requirementText('value', variables, { value: effective }) : requirementText(key, variables);
  };
  return (
    <Box sx={{ mt: 3 }}>
      <SectionDivider label={text(layout?.title ?? presentation.title)} variant="subsection">
        {layout?.note && <Alert severity="info" sx={{ mt: 1 }}>{text(layout.note)}</Alert>}
        {note && <Alert severity="info" sx={{ mt: 1 }}>{note}</Alert>}
        <FieldGrid>
          {rows.map((row, index) => {
            if (row.whenVisible && !visible.has(row.whenVisible)) return null;
            const keys = row.remaining ? fields.filter(field => !placed.has(field.id)).map(field => field.id) : row.fields ?? [];
            const shown = keys.flatMap(key => visible.get(key) ?? []);
            if (!shown.length || row.requireAll && shown.length !== keys.length) return null;
            const group = shown.map(field => <FieldRenderer key={field.id} field={field} control={control} errors={errors}
              onValueChange={row.clearOnChange ? () => clearFields(setValue, row.clearOnChange!) : undefined}
            />);
            const notice = row.notice?.content[String(values[row.notice.field] ?? '')];
            return <Fragment key={index}>
              {notice && <Alert severity="info">{text(notice, { associationName: client.branding.acronym || client.branding.name })}</Alert>}
              {row.columns ? <FieldGrid columns={shown.length === keys.length ? row.columns : 'equal'}>{group}</FieldGrid> : group}
            </Fragment>;
          })}
        </FieldGrid>
      </SectionDivider>
    </Box>
  );
}
