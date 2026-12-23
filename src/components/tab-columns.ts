// The most columns that hold every tab in even rows. A column is as wide as its
// widest tab.
export function getTabColumns(tabWidths: number[], availableWidth: number) {
  const count = tabWidths.length;
  for (let columns = count; columns > 1; columns--) {
    if (count % columns !== 0) {
      continue;
    }
    const columnWidths = Array.from({ length: columns }, (_, column) =>
      Math.max(...tabWidths.filter((_, i) => i % columns === column)),
    );
    if (sumBy(columnWidths, x => x) <= availableWidth) {
      return columns;
    }
  }
  return 1;
}
