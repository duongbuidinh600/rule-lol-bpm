/** Why a Match or a Session cannot be recorded, worded for the agent that asked. */
export class RecordingRefusal extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RecordingRefusal";
  }
}
