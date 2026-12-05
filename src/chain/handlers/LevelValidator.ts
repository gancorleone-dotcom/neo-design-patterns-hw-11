import { AbstractHandler } from "../AbstractHandler";
import { SystemErrorRecord } from "../../models/DataRecord";

const allowed = ["info", "warning", "critical"];

export class LevelValidator extends AbstractHandler {
  protected process(record: SystemErrorRecord): SystemErrorRecord {
    if (
      typeof record.level !== "string" ||
      !allowed.includes(record.level)
    ) {
      throw new Error("Invalid error level");
    }

    return record;
  }
}
