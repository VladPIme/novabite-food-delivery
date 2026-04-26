function setAlert(message, type = "success") {
  const alerts = document.getElementById("alerts");
  alerts.replaceChildren();
  const node = document.createElement("div");
  node.className = `alert ${type}`;
  node.textContent = message;
  alerts.appendChild(node);
  setTimeout(() => alerts.replaceChildren(), 3500);
}

function formatApiDetail(detail) {
  if (detail == null) return null;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((entry) => {
        if (entry && typeof entry === "object" && "msg" in entry) return String(entry.msg);
        try {
          return JSON.stringify(entry);
        } catch {
          return String(entry);
        }
      })
      .join(" · ");
  }
  if (typeof detail === "object") {
    if ("msg" in detail && detail.msg) return String(detail.msg);
    if ("message" in detail && detail.message) return String(detail.message);
    try {
      return JSON.stringify(detail);
    } catch {
      return "Request error";
    }
  }
  return String(detail);
}

function postLoginRedirect() {
  const params = new URLSearchParams(window.location.search);
  const next = params.get("next");
  if (next && next.startsWith("/") && !next.startsWith("//")) return next;
  return "/workspace";
}

const DEMO_USERS = {
  customer: {
    full_name: "Demo Customer",
    email: "customer@example.com",
    password: "strongpass123",
    role: "customer",
  },
  admin: {
    full_name: "Demo Admin",
    email: "admin@example.com",
    password: "strongpass123",
    role: "admin",
  },
};

async function api(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      message = formatApiDetail(body.detail) || message;
    } catch (error) {
      void error;
    }
    throw new Error(message);
  }
  return response.json();
}

function fillLoginForm(credentials) {
  const form = document.getElementById("loginForm");
  form.elements.email.value = credentials.email;
  form.elements.password.value = credentials.password;
}

async function loginWithCredentials(credentials) {
  const token = await api("/users/login", {
    method: "POST",
    body: JSON.stringify({
      email: credentials.email,
      password: credentials.password,
    }),
  });
  localStorage.setItem("fd_token", token.access_token);
}

async function registerDemoUser(credentials) {
  await api("/users/register", {
    method: "POST",
    body: JSON.stringify(credentials),
  });
}

async function runDemoLogin(kind, button) {
  const credentials = DEMO_USERS[kind];
  fillLoginForm(credentials);
  button.disabled = true;
  const initialText = button.textContent;
  button.textContent = "Processing...";
  try {
    try {
      await loginWithCredentials(credentials);
      window.location.href = postLoginRedirect();
      return;
    } catch (loginError) {
      try {
        await registerDemoUser(credentials);
      } catch (registerError) {
        const message = String(registerError?.message || "");
        const likelyAlreadyExists =
          message.toLowerCase().includes("already") ||
          message.includes("409") ||
          message.toLowerCase().includes("exists");
        if (!likelyAlreadyExists) {
          throw registerError;
        }
      }
      await loginWithCredentials(credentials);
      window.location.href = postLoginRedirect();
    }
  } catch (error) {
    setAlert(
      `${error.message}. Demo account may already exist with a different password. Use Register or remove that user in DB.`,
      "error",
    );
  } finally {
    button.disabled = false;
    button.textContent = initialText;
  }
}

document.getElementById("fillCustomerDemoBtn").addEventListener("click", async (event) => {
  await runDemoLogin("customer", event.currentTarget);
});

document.getElementById("fillAdminDemoBtn").addEventListener("click", async (event) => {
  await runDemoLogin("admin", event.currentTarget);
});

document.getElementById("registerForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = Object.fromEntries(new FormData(event.target).entries());
  try {
    await api("/users/register", { method: "POST", body: JSON.stringify(payload) });
    setAlert("Account created. You can login now.");
    event.target.reset();
  } catch (error) {
    setAlert(error.message, "error");
  }
});

document.getElementById("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = Object.fromEntries(new FormData(event.target).entries());
  try {
    await loginWithCredentials(payload);
    window.location.href = postLoginRedirect();
  } catch (error) {
    setAlert(error.message, "error");
  }
});
