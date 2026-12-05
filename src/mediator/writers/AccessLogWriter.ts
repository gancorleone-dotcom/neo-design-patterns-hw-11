import { AccessLogRecord } from "../../models/DataRecord";
import * as fs from "node:fs/promises";
import { join } from "node:path";

export class AccessLogWriter {
  private records: Omit<AccessLogRecord, "type">[] = [];

  constructor(private outputDir: string = "output") {}

  write(record: AccessLogRecord): void {
    this.records.push({
      timestamp: record.timestamp,
      userId: record.userId,
      ip: record.ip,
    });
  }

  async finalize(): Promise<void> {
    await fs.mkdir(this.outputDir, { recursive: true });

    await fs.writeFile(
      join(this.outputDir, "access_logs.json"),
      JSON.stringify(this.records, null, 2) + "\n",
      "utf8"
    );
  }
}
