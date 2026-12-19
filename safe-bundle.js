const fs = require('fs');

// Wo files jinki AI ko zaroorat hai
const filesToInclude = [
  'package.json',
  'firestore.rules',
  'src/App.jsx',
  'src/context/AuthContext.js',
  'src/components/HomePage.jsx',
  'src/components/RedeemAndSupport.jsx',
  'src/AdminPanel.js',
  // WelcomePage.js ya .jsx jo bhi ho, usko add kar lena agar zaroorat ho
  // 'src/components/WelcomePage.jsx' 
];

// NOTE: src/firebase.js ko hum JAN-BOOJH KAR nahi le rahe hain (Sensitive Data).

let finalContent = '';

filesToInclude.forEach(filePath => {
  if (fs.existsSync(filePath)) {
    const content = fs.readFileSync(filePath, 'utf8');
    finalContent += `\n\n==================================================\nFILE: ${filePath}\n==================================================\n`;
    finalContent += content;
  } else {
    console.log(`Warning: File not found - ${filePath}`);
  }
});

fs.writeFileSync('safe_code.txt', finalContent);
console.log('✅ Success! Safe code file (safe_code.txt) ready for AI.');