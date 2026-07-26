const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'js', 'admin.js');
let code = fs.readFileSync(file, 'utf8');

// Replace imports
code = code.replace(/import\s*\{[\s\S]*?\}\s*from\s*'(\.\/db\.js)';/, "import { initDB } from '$1';\n\nlet DB_BOOKINGS, DB_SETTINGS, DB_AUTH, DB_SLIDES;\n\nfunction padZero(num) { return num.toString().padStart(2, '0'); }\nfunction formatDate(iso) { return new Date(iso).toISOString().slice(0, 10); }\nfunction formatCurrency(amount) { return 'Rp ' + Number(amount).toLocaleString('id-ID'); }\nfunction showLoader(v) { document.getElementById('pageLoader').style.display = v ? 'flex' : 'none'; }\n");

// Replace DOMContentLoaded Auth check
code = code.replace(/document\.addEventListener\('DOMContentLoaded', async \(\) => \{[\s\S]*?initAdminApp\(\);\n\s*\} catch \(error\) \{[\s\S]*?\}\n\}\);/, 
`document.addEventListener('DOMContentLoaded', async () => {
  try {
    const dbs = await initDB();
    DB_BOOKINGS = dbs.bookings;
    DB_SETTINGS = dbs.settings;
    DB_AUTH = dbs.auth;
    DB_SLIDES = dbs.slides;

    if (!DB_AUTH.isLoggedIn()) {
      window.location.href = 'login.html';
      return;
    }
    
    const currentUser = DB_AUTH.getCurrentUser() || {};
    document.getElementById('userName').textContent = currentUser.fullname || currentUser.username || 'Admin';
    if(currentUser.fullname || currentUser.username) {
      document.getElementById('userAvatar').textContent = (currentUser.fullname || currentUser.username).charAt(0).toUpperCase();
    }
    
    document.getElementById('logoutBtn').addEventListener('click', () => {
      DB_AUTH.logout();
      window.location.href = 'login.html';
    });

    initAdminApp();
  } catch (error) {
    console.error('Error in auth check:', error);
    showLoader(false);
  }
});`);

// Replace Services calls
code = code.replace(/BookingService\.getAll\(\)/g, 'DB_BOOKINGS.getAll()');
code = code.replace(/SettingsService\.getAll\(\)/g, 'DB_SETTINGS.getAll()');
code = code.replace(/SlidesService\.getAll\(\)/g, 'DB_SLIDES.getAll()');
code = code.replace(/AuthService\.getAllUsers\(\)/g, 'DB_AUTH.getAllUsers()');
code = code.replace(/BookingService\.updateBookingStatus/g, 'DB_BOOKINGS.updateStatus');
code = code.replace(/BookingService\.deleteBooking/g, 'DB_BOOKINGS.delete');
code = code.replace(/SlidesService\.deleteSlide/g, 'DB_SLIDES.delete');
code = code.replace(/SettingsService\.setMany/g, 'DB_SETTINGS.setMany');
code = code.replace(/AuthService\.deleteUser/g, 'DB_AUTH.deleteUser');
code = code.replace(/BookingService\.addBooking/g, 'DB_BOOKINGS.create');
code = code.replace(/SlidesService\.addSlide/g, 'DB_SLIDES.add');
code = code.replace(/AuthService\.register/g, 'DB_AUTH.register');
code = code.replace(/BookingService\./g, 'DB_BOOKINGS.');
code = code.replace(/SettingsService\./g, 'DB_SETTINGS.');
code = code.replace(/AuthService\./g, 'DB_AUTH.');
code = code.replace(/SlidesService\./g, 'DB_SLIDES.');

fs.writeFileSync(file, code);
console.log('Fixed admin.js');
