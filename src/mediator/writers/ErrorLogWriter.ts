import { SystemErrorRecord } from "../../models/DataRecord";
import * as fs from "node:fs/promises";
import { join } from "node:path";

export class ErrorLogWriter {
  private lines: string[] = [];

  constructor(private outputDir: string = "output") {}

  write(record: SystemErrorRecord): void {
    this.lines.push(
      JSON.stringify({
        timestamp: record.timestamp,
        level: record.level,
        message: record.message,
      })
    );
  }

  async finalize(): Promise<void> {
    await fs.mkdir(this.outputDir, { recursive: true });

    const content = this.lines.length > 0
      ? this.lines.join("\n") + "\n"
      : "";

    await fs.writeFile(
      join(this.outputDir, "errors.jsonl"),
      content,
      "utf8"
    );
  }
}
