import { AbstractHandler } from "../AbstractHandler";
import { TransactionRecord } from "../../models/DataRecord";

export class AmountParser extends AbstractHandler {
  protected process(record: TransactionRecord): TransactionRecord {
    if (
      (typeof record.amount !== "string" &&
        typeof record.amount !== "number") ||
      (typeof record.amount === "string" && record.amount.trim() === "")
    ) {
      throw new Error("Missing or invalid amount");
    }

    const amount = Number(record.amount);

    if (!Number.isFinite(amount)) {
      throw new Error("Invalid amount");
    }

    return {
      ...record,
      amount,
    };
  }
}
