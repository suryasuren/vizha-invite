export class ResponseContractError extends Error {
  constructor() {
    super("API response contract violation.");
    this.name = "ResponseContractError";
    this.code = "RESPONSE_CONTRACT_INVALID";
  }
}
