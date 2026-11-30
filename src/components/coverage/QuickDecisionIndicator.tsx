import QuickDecisionIcon from "./QuickDecisionIcon";
import { quickDecisionName } from "../../content/interactionLabels";

export default function QuickDecisionIndicator() {
  return (
    <QuickDecisionIcon
      color="success"
      titleAccess={quickDecisionName}
      sx={{ fontSize: "1.25rem", verticalAlign: "middle", pl: 0.5 }}
    />
  );
}
