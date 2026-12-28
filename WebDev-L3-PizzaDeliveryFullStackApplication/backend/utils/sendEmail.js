
const sendEmail = async (options) => {
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: "Pizza Delivery <onboarding@resend.dev>",
        to: [options.email],
        subject: options.subject,
        text: options.message,
        html: options.html
      })
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.message || "Resend email sending failed"
      );
    }

    console.log("Email sent successfully:", result.id);
    return result;

  } catch (error) {
    console.error("RESEND EMAIL ERROR:", error.message);
    throw error;
  }
};

module.exports = sendEmail;
