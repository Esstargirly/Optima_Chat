export function validateUsername(username) {
  const usernameRegex = /^[a-zA-Z0-9]{3,15}$/;
  return usernameRegex.test(username);
}

export function validateEmail(email) {
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,32}$/;
  return emailRegex.test(email);
}

// 8 to 64 characters, with a lowercase letter, an uppercase letter,
// a number and a special character. No spaces.
export function validatePassword(password) {
  return (
    password.length >= 8 &&
    password.length <= 64 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9\s]/.test(password) &&
    !/\s/.test(password)
  );
}