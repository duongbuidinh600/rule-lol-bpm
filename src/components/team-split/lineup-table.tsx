import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { DailyLineup } from "@/lib/domain/types";

/** The two confirmed teams side by side, without Slot numbers. */
export function LineupTable({ lineup }: { lineup: DailyLineup }) {
  return (
    <Table className="table-fixed">
      <TableHeader>
        <TableRow>
          <TableHead scope="col" className="text-esports-blue">
            Đội Xanh
          </TableHead>
          <TableHead scope="col" className="text-esports-red">
            Đội Đỏ
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {lineup.blue.map((name, index) => (
          <TableRow key={lineup.memberIds[index]}>
            <TableCell className="break-words font-semibold">{name}</TableCell>
            <TableCell className="break-words font-semibold">
              {lineup.red[index]}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
