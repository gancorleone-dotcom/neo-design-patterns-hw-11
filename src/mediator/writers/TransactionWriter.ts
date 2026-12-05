import { TransactionRecord } from "../../models/DataRecord";
import * as fs from "node:fs/promises";
import { join } from "node:path";

export class TransactionWriter {
  private lines: string[] = ["timestamp,amount,currency"];

  constructor(private outputDir: string = "output") {}

  write(record: TransactionRecord): void {
    const row = [
      record.timestamp,
      record.amount,
      record.currency,
    ].map((value) => this.escapeCell(String(value)));

    this.lines.push(row.join(","));
  }

  async finalize(): Promise<void> {
    await fs.mkdir(this.outputDir, { recursive: true });

    await fs.writeFile(
      join(this.outputDir, "transactions.csv"),
      this.lines.join("\r\n") + "\r\n",
      "utf8"
    );
  }

  private escapeCell(value: string): string {
    if (/[",\r\n]/.test(value)) {
      return '"' + value.replace(/"/g, '""') + '"';
    }

    return value;
  }
}
