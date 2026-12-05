import { AbstractHandler } from "../AbstractHandler";
import { TransactionRecord } from "../../models/DataRecord";

export class CurrencyNormalizer extends AbstractHandler {
  protected process(record: TransactionRecord): TransactionRecord {
    if (typeof record.currency !== "string") {
      throw new Error("Missing or invalid currency");
    }

    const currency = record.currency.trim().toUpperCase();

    if (!/^[A-Z]{3}$/.test(currency)) {
      throw new Error("Invalid currency code");
    }

    return {
      ...record,
      currency,
    };
  }
}
