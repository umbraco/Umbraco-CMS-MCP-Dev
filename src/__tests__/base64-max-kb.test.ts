import { jest } from "@jest/globals";
import {
  DEFAULT_BASE64_MAX_BYTES,
  configureBase64MaxKb,
  getBase64MaxBytes,
  parseBase64MaxKb,
} from "../umbraco-api/runtime-context.js";

describe("UMBRACO_BASE64_MAX_KB parsing", () => {
  afterEach(() => {
    configureBase64MaxKb(undefined);
    jest.restoreAllMocks();
  });

  it("parses a whole number of KiB into bytes", () => {
    expect(parseBase64MaxKb("5120")).toBe(5120 * 1024);
    expect(parseBase64MaxKb(" 64 ")).toBe(64 * 1024);
  });

  it("parses a number (an unquoted wrangler [vars] entry)", () => {
    expect(parseBase64MaxKb(5120)).toBe(5120 * 1024);
  });

  it.each([0, -5, 1.5, Number.NaN, Number.POSITIVE_INFINITY])("rejects the number %p", (raw) => {
    expect(parseBase64MaxKb(raw)).toBeUndefined();
  });

  it.each(["", "0", "-5", "1.5", "10kb", "abc", "99999999999999999999"])("rejects %j", (raw) => {
    expect(parseBase64MaxKb(raw)).toBeUndefined();
  });

  it("keeps the 10 KiB default when unset", () => {
    configureBase64MaxKb("64");
    configureBase64MaxKb(undefined);
    expect(getBase64MaxBytes()).toBe(DEFAULT_BASE64_MAX_BYTES);
  });

  it("applies a valid value", () => {
    configureBase64MaxKb("5120");
    expect(getBase64MaxBytes()).toBe(5 * 1024 * 1024);
  });

  it("keeps the default and warns on an invalid value, so a typo never removes the limit", () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    configureBase64MaxKb("5MB");
    expect(getBase64MaxBytes()).toBe(DEFAULT_BASE64_MAX_BYTES);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("Ignoring UMBRACO_BASE64_MAX_KB"));
  });

  it("applies a number value", () => {
    configureBase64MaxKb(2048);
    expect(getBase64MaxBytes()).toBe(2048 * 1024);
  });

  it("warns once per invalid value, not on every call (the Worker applies it per session)", () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    configureBase64MaxKb("7MB");
    configureBase64MaxKb("7MB");
    configureBase64MaxKb("7MB");
    expect(warn).toHaveBeenCalledTimes(1);
    configureBase64MaxKb("8MB");
    expect(warn).toHaveBeenCalledTimes(2);
  });
});
