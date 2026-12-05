import { isIPv4 } from "node:net";
import { AbstractHandler } from "../AbstractHandler";
import { AccessLogRecord } from "../../models/DataRecord";

export class IpValidator extends AbstractHandler {
  protected process(record: AccessLogRecord): AccessLogRecord {
    if (typeof record.ip !== "string" || !isIPv4(record.ip)) {
      throw new Error("Invalid IPv4 address");
    }

    return record;
  }
}
