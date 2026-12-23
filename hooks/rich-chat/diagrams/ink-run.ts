export type InkStyle = {
  color: string | undefined;
  background?: string | undefined;
  isBold?: boolean;
  isInverse?: boolean;
};

export type InkRun = InkStyle & { text: string };

export function isSameStyle(left: InkStyle, right: InkStyle): boolean {
  return (
    left.color === right.color &&
    left.background === right.background &&
    left.isBold === right.isBold &&
    left.isInverse === right.isInverse
  );
}
