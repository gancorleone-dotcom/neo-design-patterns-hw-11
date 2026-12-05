import { AbstractHandler } from "../AbstractHandler";
import { DataRecord } from "../../models/DataRecord";

export class TimestampParser extends AbstractHandler {
  protected process(record: DataRecord): DataRecord {
    if (
      typeof record.timestamp !== "string" ||
      record.timestamp.trim() === ""
    ) {
      throw new Error("Missing or invalid timestamp");
    }

    const date = new Date(record.timestamp);

    if (Number.isNaN(date.getTime())) {
      throw new Error("Invalid timestamp");
    }

    return {
      ...record,
      timestamp: date.toISOString(),
    };
  }
}
