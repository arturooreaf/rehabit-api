jest.mock("../../src/common/middlewares/rateLimit.middleware", () =>
  jest.requireActual("../mocks").passThroughLimiters(),
);
jest.mock("../../src/common/email/resend.client", () =>
  jest.requireActual("../mocks").resendClientMock(),
);

import { resendClient } from "../../src/common/email/resend.client";
import { sendEmail } from "../../src/common/email/email";
import { api, signedInAs } from "../helpers";

const send = jest.mocked(resendClient.emails.send);

const aMessage = {
  to: "delivered@resend.dev",
  subject: "Your appointment is confirmed",
  text: "See you on Monday at 9:30.",
};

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

describe("sendEmail", () => {
  it("returns the id Resend gives to the email", async () => {
    send.mockResolvedValue(accepted("re_123"));

    await expect(sendEmail(aMessage)).resolves.toEqual({
      outcome: "sent",
      id: "re_123",
    });
  });

  it("sends it from the configured sender", async () => {
    send.mockResolvedValue(accepted("re_123"));

    await sendEmail(aMessage);

    expect(send).toHaveBeenCalledWith({
      from: "Rehabit Test <no-reply@example.com>",
      ...aMessage,
    });
  });

  it("returns rejected when Resend refuses the email", async () => {
    send.mockResolvedValue(rejected());

    await expect(sendEmail(aMessage)).resolves.toEqual({
      outcome: "rejected",
    });
  });

  it("lets the error through when Resend cannot be reached", async () => {
    send.mockRejectedValue(new Error("getaddrinfo ENOTFOUND api.resend.com"));

    await expect(sendEmail(aMessage)).rejects.toThrow("ENOTFOUND");
  });
});

describe("POST /emails", () => {
  it("no longer exists, so a signed-in user cannot send any email", async () => {
    const response = await api()
      .post("/emails")
      .set(signedInAs())
      .send(aMessage);

    expect(response.status).toBe(404);
    expect(response.body.code).toBe("route_not_found");
    expect(send).not.toHaveBeenCalled();
  });
});
