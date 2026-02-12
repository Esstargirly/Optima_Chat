import { validateUsername, validateEmail, validatePassword } from "./validation.js";

const wrapper = document.getElementById('formwrapper');
const signUpForm = document.getElementById("signupForm");
const loginForm = document.getElementById("loginForm");
const modal = document.getElementById("msgModal");
const modalTitle = document.getElementById("modalTitle");
const modalMsg = document.getElementById("modalMsg");
const closeBtn = document.getElementById("close");

const username = document.getElementById("username");
const email = document.getElementById("email");
const Loginemail = document.getElementById("Loginemail")
const password = document.getElementById("password");
const Loginpassword = document.getElementById("Loginpassword")

const usernameError = document.getElementById("usernameError");
const signupEmailError = document.getElementById("signupEmailError");
const signupPasswordError = document.getElementById("signupPasswordError");
const loginEmailError = document.getElementById("loginEmailError");
const loginPasswordError = document.getElementById("loginPasswordError")

username.addEventListener("input", () =>{
    const value = username.value.trim();
    usernameError.textContent = validateUsername(value)? "": "Username must be 3-15 letters or numbers";
});

email.addEventListener("input", ()=>{
    const value = email.value.trim();
    signupEmailError.textContent = validateEmail(value)? "": "Enter a valid email. The email must contain the @ symbol";
});
Loginemail.addEventListener("input", () =>{
    const value = Loginemail.value.trim();
    loginEmailError.textContent = validateEmail(value)? "": "Enter a valid email. The email must contain the @ symbol"
})
password.addEventListener("input", ()=>{
    const value = password.value.trim();
    signupPasswordError.textContent = validatePassword(value)? "" : "Password must contain an uppercase letter, a lowercase letter, a number, a special character and should be between 8 to 20 characters";
});
// Loginpassword.addEventListener("input", ()=>{
//     const value = Loginpassword.value.trim();
//     loginPasswordError.textContent = validatePassword(value)? "" : "Password must be strong";
// });

signUpForm.addEventListener("submit", async function (e) {
  e.preventDefault();

  let valid = true;

  const usernameValue = username.value.trim();
  const emailValue = email.value.trim();
  const passwordValue = password.value.trim();

  if (!validateUsername(usernameValue)) {
    usernameError.textContent = "Invalid username";
    valid = false;
  }

  if (!validateEmail(emailValue)) {
    signupEmailError.textContent = "Invalid email";
    valid = false;
  }

  if (!validatePassword(passwordValue)) {
    signupPasswordError.textContent = "Invalid password";
    valid = false;
  }

  if (!valid) return;

  try {
    const response = await fetch("http://localhost:3000/signup", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        username: usernameValue,
        email: emailValue,
        password: passwordValue
      })
    });
    console.log(response);
    const data = await response.json();
    console.log(data);
    
    if (response.ok) { 
      showModal(data.message)
      //alert(data.message);
      signUpForm.reset();

      closeBtn.onclick =() => {
        modal.style.display = "none";
        window.location.href = data.redirect;
      }
    } else {
      showModal(data.error)
      //alert(data.error);
    }
  } catch (err) {
    console.error(err);
    alert("Server error");
  }
});

function showModal(message) {
  modalMsg.textContent = message;
  modal.style.display = "flex";
}
closeBtn.addEventListener("click", () => {
  modal.style.display = "none";
});

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  let valid = true;

  const emailValue = Loginemail.value.trim();
  const passwordValue = Loginpassword.value.trim();

  if (!validateEmail(emailValue)) {
    loginEmailError.textContent = "Invalid email";
    valid = false;
  }

  if (!validatePassword(passwordValue)) {
    loginPasswordError.textContent = "Invalid password";
    valid = false;
  }

  if (!valid) return;

  try {
    const response = await fetch("http://localhost:3000/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        email: emailValue,
        password: passwordValue
      })
    });

    const data = await response.json();

    if (response.ok) {
      showModal(data.message)
      // alert(data.message);
      loginForm.reset();

      closeBtn.onclick = ()=>{
        modal.style.display = "none";
        window.location.href = data.redirect;
      }
    } else {
      showModal(data.error)
      // alert(data.error);
    }
  } catch (err) {
    console.error(err);
    alert("Server error");
  }
});

        const togglebtn = document.getElementById('togglebtn');
        const toggleHeading = document.getElementById('toggleHeading');
        const toggleText = document.getElementById('toggleText');

        togglebtn.addEventListener('click',  ()=> {
            wrapper.classList.toggle('active');

            if (wrapper.classList.contains('active')){
                toggleHeading.textContent = "Already have an account?";
                toggleText.textContent = "Login to your account";
                togglebtn.textContent = "Login";
            }
            else{
                toggleHeading.textContent = "Don't have an account?";
                toggleText.textContent = "Sign up to get started!"
                togglebtn.textContent = "Sign Up"
            }
        })