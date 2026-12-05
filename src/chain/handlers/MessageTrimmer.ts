import { AbstractHandler } from "../AbstractHandler";
import { SystemErrorRecord } from "../../models/DataRecord";

export class MessageTrimmer extends AbstractHandler {
  protected process(record: SystemErrorRecord): SystemErrorRecord {
    if (
      typeof record.message !== "string" ||
      record.message.trim() === ""
    ) {
      throw new Error("Missing or invalid message");
    }

    const message = Array.from(record.message.trim())
      .slice(0, 255)
      .join("");

    return {
      ...record,
      message,
    };
  }
}
