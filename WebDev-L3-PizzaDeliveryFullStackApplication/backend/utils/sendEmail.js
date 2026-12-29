
const sendEmail = async (options) => {
  try {
    if (!process.env.BREVO_API_KEY) {
      throw new Error("BREVO_API_KEY is missing");
    }

    const response = await fetch(
      "https://api.brevo.com/v3/smtp/email",
      {
        method: "POST",
        headers: {
          "api-key": process.env.BREVO_API_KEY,
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        body: JSON.stringify({
          sender: {
            name: process.env.BREVO_SENDER_NAME || "PizzaHub",
            email: process.env.BREVO_SENDER_EMAIL || "dadivinodhanandh@gmail.com"
          },
          to: [
            {
              email: options.email
            }
          ],
          subject: options.subject,
          textContent: options.message,
          htmlContent: options.html || options.message
        })
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.message || "Brevo email sending failed"
      );
    }

    console.log("Brevo email sent:", result.messageId);
    return result;

  } catch (error) {
    console.error("BREVO EMAIL ERROR:", error.message);
    throw error;
  }
};

module.exports = sendEmail;
