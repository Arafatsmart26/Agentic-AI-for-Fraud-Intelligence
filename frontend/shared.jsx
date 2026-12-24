import { Select } from "@base-ui/react/select";
import { Dialog } from "@base-ui/react/dialog";
import { ChevronDown, Check, X } from "lucide-react";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";

export const num = (n) => n.toLocaleString("en-US");
export const usd = (n, compact = false) =>
  (n / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    ...(compact ? { notation: "compact", maximumFractionDigits: 1 } : {}),
  });
export const date = (d) =>
  new Date(d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
export const colors = {
  Critical: "#ff6376",
  High: "#ff9855",
  Medium: "#f4c646",
  Low: "#34c799",
};
export const risks = Object.keys(colors);

export async function api(url, body) {
  const csv = typeof body === "string";
  const res = await fetch(
    "/api/" + url,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: {
            "X-Workspace": "local",
            "Content-Type": csv ? "text/csv" : "application/json",
          },
          body: csv ? body : JSON.stringify(body),
        },
  );
  const result = await res.json();
  if (!res.ok)
    throw Error(
      res.status === 409
        ? "This case changed. Refresh the page before saving."
        : result.error || "Request failed.",
    );
  return result;
}

export function Choice({
  items,
  value,
  onChange,
  label,
  icon: Icon,
  className = "",
}) {
  const options = items.map((x) =>
    typeof x === "string" ? { label: x, value: x } : x,
  );
  return (
    <Select.Root items={options} value={value} onValueChange={onChange}>
      <Select.Trigger aria-label={label} className={"choice " + className}>
        {Icon && <Icon size={16} />}
        <Select.Value />
        <Select.Icon>
          <ChevronDown size={14} />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner
          alignItemWithTrigger={false}
          align="end"
          sideOffset={6}
          className="select-pos"
        >
          <Select.Popup className="options">
            <Select.List>
              {options.map((x) => (
                <Select.Item key={x.value} value={x.value}>
                  <Select.ItemText>{x.label}</Select.ItemText>
                  <Select.ItemIndicator>
                    <Check size={15} />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}

export function Modal({
  title,
  close,
  drawer = false,
  children,
  locked = false,
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v && !locked) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="veil" />
        <Dialog.Popup className={drawer ? "popup drawer" : "popup"}>
          <div className="between pop-head">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={locked}
                  aria-label="Close"
                />
              }
            >
              <X />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Risk({ risk }) {
  return (
    <Badge
      variant="outline"
      className="risk"
      style={{ "--risk": colors[risk] }}
    >
      <i />
      {risk}
    </Badge>
  );
}
export function Status({ value }) {
  return (
    <span className="status" data-state={value}>
      <i />
      {value}
    </span>
  );
}
