/** The participants beside the chosen report; above it on a phone. */
export function PlayerLayout({ list, children }: { list: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <div className="min-w-0">{list}</div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
