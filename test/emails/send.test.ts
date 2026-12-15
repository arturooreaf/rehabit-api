jest.mock("../../src/common/middlewares/rateLimit.middleware", () =>
  jest.requireActual("../mocks").passThroughLimiters(),
);
jest.mock("../../src/modules/email/infra/resend.client", () =>
  jest.requireActual("../mocks").resendClientMock(),
);

import { resendClient } from "../../src/modules/email/infra/resend.client";
import { api, invalidInputAt, signedInAs } from "../helpers";

const send = jest.mocked(resendClient.emails.send);

const anEmail = {
  to: "delivered@resend.dev",
  subject: "Your appointment is confirmed",
  text: "See you on Monday at 9:30.",
};

// What Resend answers when it accepts or rejects an email.
const accepted = (id: string) =>
  ({ data: { id }, error: null, headers: null }) as Awaited<
    ReturnType<typeof send>
  >;
const rejected = () =>
  ({
    data: null,
    error: {
      name: "validation_error",
      message: "Invalid `to` field",
      statusCode: 422,
    },
    headers: null,
  }) as unknown as Awaited<ReturnType<typeof send>>;

describe("POST /emails", () => {
  it("sends the email and answers 202 with its id", async () => {
    send.mockResolvedValue(accepted("re_123"));

    const response = await api()
      .post("/emails")
      .set(signedInAs())
      .send(anEmail);

    expect(response.status).toBe(202);
    expect(response.body).toEqual({ id: "re_123" });
  });

  it("sends it from the configured sender, with what the client wrote", async () => {
    send.mockResolvedValue(accepted("re_123"));

    await api().post("/emails").set(signedInAs()).send(anEmail);

    expect(send).toHaveBeenCalledWith({
      from: "Rehabit Test <no-reply@example.com>",
      ...anEmail,
    });
  });

  it("ignores a from address sent by the client", async () => {
    send.mockResolvedValue(accepted("re_123"));

    await api()
      .post("/emails")
      .set(signedInAs())
      .send({ ...anEmail, from: "ceo@bank.example" });

    expect(send.mock.calls[0]![0].from).toBe(
      "Rehabit Test <no-reply@example.com>",
    );
  });

  it("answers 502 when Resend rejects the email", async () => {
    send.mockResolvedValue(rejected());

    const response = await api()
      .post("/emails")
      .set(signedInAs())
      .send(anEmail);

    expect(response.status).toBe(502);
    expect(response.body).toEqual({
      code: "email_not_sent",
      message: "Could not send email",
    });
  });

  it("answers 500 when Resend cannot be reached", async () => {
    send.mockRejectedValue(new Error("getaddrinfo ENOTFOUND api.resend.com"));

    const response = await api()
      .post("/emails")
      .set(signedInAs())
      .send(anEmail);

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      code: "internal_error",
      message: "Internal server error",
    });
  });

  it("trims the fields before sending them", async () => {
    send.mockResolvedValue(accepted("re_123"));

    await api()
      .post("/emails")
      .set(signedInAs())
      .send({
        to: ` ${anEmail.to} `,
        subject: ` ${anEmail.subject}`,
        text: `${anEmail.text}\n`,
      });

    expect(send).toHaveBeenCalledWith({
      from: "Rehabit Test <no-reply@example.com>",
      ...anEmail,
    });
  });

  it("answers 400 with every invalid field when the body is empty", async () => {
    const response = await api().post("/emails").set(signedInAs()).send({});

    expect(response.status).toBe(400);
    expect(response.body).toEqual(invalidInputAt("to", "subject", "text"));
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    ["a subject that is a number", { subject: 1 }, "subject"],
    ["a null text", { text: null }, "text"],
    ["an empty text", { text: "" }, "text"],
    ["a subject made of spaces", { subject: "   " }, "subject"],
    ["a subject of 201 characters", { subject: "s".repeat(201) }, "subject"],
    ["a text of 10001 characters", { text: "t".repeat(10_001) }, "text"],
    ["a recipient without @", { to: "not-an-email" }, "to"],
    [
      "two recipients in one string",
      { to: "a@example.com,b@example.com" },
      "to",
    ],
  ])(
    "answers 400 for %s, without sending anything",
    async (_case, change, field) => {
      const response = await api()
        .post("/emails")
        .set(signedInAs())
        .send({ ...anEmail, ...change });

      expect(response.status).toBe(400);
      expect(response.body).toEqual(invalidInputAt(field));
      expect(send).not.toHaveBeenCalled();
    },
  );

  it("refuses a request without a token, without sending anything", async () => {
    const response = await api().post("/emails").send(anEmail);

    expect(response.status).toBe(401);
    expect(send).not.toHaveBeenCalled();
  });
});
