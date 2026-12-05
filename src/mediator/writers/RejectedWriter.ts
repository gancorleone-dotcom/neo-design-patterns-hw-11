import * as fs from "node:fs/promises";
import { join } from "node:path";

export class RejectedWriter {
  private lines: string[] = [];

  constructor(private outputDir: string = "output") {}

  write(record: unknown, error: string): void {
    this.lines.push(JSON.stringify({ record, error }));
  }

  async finalize(): Promise<void> {
    await fs.mkdir(this.outputDir, { recursive: true });

    const content = this.lines.length > 0
      ? this.lines.join("\n") + "\n"
      : "";

    await fs.writeFile(
      join(this.outputDir, "rejected.jsonl"),
      content,
      "utf8"
    );
  }
}
