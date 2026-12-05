import { DataRecord } from "../models/DataRecord";
import { AccessLogWriter } from "./writers/AccessLogWriter";
import { TransactionWriter } from "./writers/TransactionWriter";
import { ErrorLogWriter } from "./writers/ErrorLogWriter";
import { RejectedWriter } from "./writers/RejectedWriter";

export class ProcessingMediator {
  private writerMap: {
    access_log: AccessLogWriter;
    transaction: TransactionWriter;
    system_error: ErrorLogWriter;
  };

  constructor(
    accessLogWriter: AccessLogWriter,
    transactionWriter: TransactionWriter,
    errorLogWriter: ErrorLogWriter,
    private rejectedWriter: RejectedWriter
  ) {
    this.writerMap = {
      access_log: accessLogWriter,
      transaction: transactionWriter,
      system_error: errorLogWriter,
    };
  }

  onSuccess(record: DataRecord): void {
    switch (record.type) {
      case "access_log":
        this.writerMap.access_log.write(record);
        break;
      case "transaction":
        this.writerMap.transaction.write(record);
        break;
      case "system_error":
        this.writerMap.system_error.write(record);
        break;
    }
  }

  onRejected(original: unknown, error: string): void {
    this.rejectedWriter.write(original, error);
  }

  async finalize(): Promise<void> {
    await Promise.all([
      this.writerMap.access_log.finalize(),
      this.writerMap.transaction.finalize(),
      this.writerMap.system_error.finalize(),
      this.rejectedWriter.finalize(),
    ]);
  }
}
