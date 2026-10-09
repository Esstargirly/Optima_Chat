import { validateUsername, validateEmail, validatePassword } from "./validation.js";

const wrapper = document.getElementById("formwrapper");
const signUpForm = document.getElementById("signupForm");
const loginForm = document.getElementById("loginForm");
const modal = document.getElementById("msgModal");
const modalMsg = document.getElementById("modalMsg");
const closeBtn = document.getElementById("close");

const username = document.getElementById("username");
const email = document.getElementById("email");
const Loginemail = document.getElementById("Loginemail");
const password = document.getElementById("password");
const Loginpassword = document.getElementById("Loginpassword");

const usernameError = document.getElementById("usernameError");
const signupEmailError = document.getElementById("signupEmailError");
const signupPasswordError = document.getElementById("signupPasswordError");
const loginEmailError = document.getElementById("loginEmailError");
const loginPasswordError = document.getElementById("loginPasswordError");

const EMAIL_MSG = "Enter a valid email. The email must contain the @ symbol";
const PASSWORD_MSG =
  "Password must contain an uppercase letter, a lowercase letter, a number, a special character and should be between 8 to 64 characters";

/* ---------- popup message ---------- */

// if a redirect is given, the user is sent there when they close the popup
let pendingRedirect = null;

function showModal(message, redirectTo = null) {
  pendingRedirect = redirectTo;
  modalMsg.textContent = message;
  modal.style.display = "flex";
  closeBtn.focus();
}

function closeModal() {
  modal.style.display = "none";
  if (pendingRedirect) {
    const url = pendingRedirect;
    pendingRedirect = null;
    window.location.href = url;
  }
}

closeBtn.addEventListener("click", closeModal);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && modal.style.display === "flex") closeModal();
});

/* ---------- send a request to the server ---------- */

async function sendRequest(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  return { ok: response.ok, data };
}

/* ---------- live validation while typing ---------- */

username.addEventListener("input", () => {
  usernameError.textContent = validateUsername(username.value.trim())
    ? ""
    : "Username must be 3-15 letters or numbers";
});

email.addEventListener("input", () => {
  signupEmailError.textContent = validateEmail(email.value.trim()) ? "" : EMAIL_MSG;
});

Loginemail.addEventListener("input", () => {
  loginEmailError.textContent = validateEmail(Loginemail.value.trim()) ? "" : EMAIL_MSG;
});

password.addEventListener("input", () => {
  signupPasswordError.textContent = validatePassword(password.value) ? "" : PASSWORD_MSG;
});

// login does not check password strength, it only needs to match the saved one
Loginpassword.addEventListener("input", () => {
  loginPasswordError.textContent = "";
});

/* ---------- signup ---------- */

signUpForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const usernameValue = username.value.trim();
  const emailValue = email.value.trim();
  const passwordValue = password.value; // passwords are not trimmed

  usernameError.textContent = "";
  signupEmailError.textContent = "";
  signupPasswordError.textContent = "";

  let valid = true;
  if (!validateUsername(usernameValue)) {
    usernameError.textContent = "Username must be 3-15 letters or numbers";
    valid = false;
  }
  if (!validateEmail(emailValue)) {
    signupEmailError.textContent = EMAIL_MSG;
    valid = false;
  }
  if (!validatePassword(passwordValue)) {
    signupPasswordError.textContent = PASSWORD_MSG;
    valid = false;
  }
  if (!valid) return;

  const submitBtn = signUpForm.querySelector(".submitbtn");
  submitBtn.disabled = true;

  try {
    const { ok, data } = await sendRequest("/signup", {
      username: usernameValue,
      email: emailValue,
      password: passwordValue,
    });

    if (ok) {
      signUpForm.reset();
      showModal(data.message, data.redirect);
    } else {
      showModal(data.error || "Something went wrong");
    }
  } catch (err) {
    console.error(err);
    showModal("Could not reach the server. Please try again.");
  } finally {
    submitBtn.disabled = false;
  }
});

/* ---------- login ---------- */

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const emailValue = Loginemail.value.trim();
  const passwordValue = Loginpassword.value; // passwords are not trimmed

  loginEmailError.textContent = "";
  loginPasswordError.textContent = "";

  let valid = true;
  if (!validateEmail(emailValue)) {
    loginEmailError.textContent = EMAIL_MSG;
    valid = false;
  }
  if (!passwordValue) {
    loginPasswordError.textContent = "Enter your password";
    valid = false;
  }
  if (!valid) return;

  const submitBtn = loginForm.querySelector(".submitbtn");
  submitBtn.disabled = true;

  try {
    const { ok, data } = await sendRequest("/login", {
      email: emailValue,
      password: passwordValue,
    });

    if (ok) {
      loginForm.reset();
      showModal(data.message, data.redirect);
    } else {
      showModal(data.error || "Something went wrong");
    }
  } catch (err) {
    console.error(err);
    showModal("Could not reach the server. Please try again.");
  } finally {
    submitBtn.disabled = false;
  }
});

/* ---------- switch between login and signup ---------- */

const togglebtn = document.getElementById("togglebtn");
const toggleHeading = document.getElementById("toggleHeading");
const toggleText = document.getElementById("toggleText");

togglebtn.addEventListener("click", () => {
  wrapper.classList.toggle("active");

  if (wrapper.classList.contains("active")) {
    toggleHeading.textContent = "Already have an account?";
    toggleText.textContent = "Login to your account";
    togglebtn.textContent = "Login";
  } else {
    toggleHeading.textContent = "Don't have an account?";
    toggleText.textContent = "Sign up to get started!";
    togglebtn.textContent = "Sign Up";
  }
});