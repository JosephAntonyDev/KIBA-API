export function validNames(names: string[]) {
  return (
    names.every((n) => n && n.length <= 28) &&
    new Set(names.map((n) => n.normalize().toLowerCase())).size === names.length
  );
}
