import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getDatabase, ref, set, get, update, push, onValue, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyBddB7gIauZ_mitaQ79dXQcxo39PB5L3ww",
  authDomain: "cashclip-167a7.firebaseapp.com",
  databaseURL: "https://cashclip-167a7-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "cashclip-167a7",
  storageBucket: "cashclip-167a7.firebasestorage.app",
  messagingSenderId: "1022856305876",
  appId: "1:1022856305876:web:89227c96c72bfda8462f41",
  measurementId: "G-GH485Y5LWH"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

const HADIAH_HARIAN = [100, 100, 110, 120, 130, 140, 150];
const SATU_HARI_MS = 86400000;

let modeAuth = 'login';
let currentUser = null;
let userData = { saldo: 0, streak: 0, lastCheckinTime: 0, lastAdTime: 0 };
let sedangNonton = false;
let intervalIklan = null;

// TOAST HELPER
window.showToast = (pesan, tipe = 'success') => {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${tipe}`;
  toast.innerText = pesan;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(-10px)';
    toast.style.transition = '0.2s';
    setTimeout(() => toast.remove(), 220);
  }, 3200);
};

// UI SELECTOR HELPERS
window.pilihWallet = (el, metode) => {
  document.querySelectorAll('.wallet-option').forEach(btn => btn.classList.remove('selected'));
  el.classList.add('selected');
  document.getElementById('metodeTarik').value = metode;
};

window.pilihNominal = (el, nominal) => {
  document.querySelectorAll('.nominal-option').forEach(btn => btn.classList.remove('selected'));
  el.classList.add('selected');
  document.getElementById('nominalTarik').value = nominal;
};

window.setModeAuth = (mode) => {
  modeAuth = mode;
  document.getElementById('tabLogin').classList.toggle('active', mode === 'login');
  document.getElementById('tabDaftar').classList.toggle('active', mode === 'daftar');
  document.getElementById('btnAuth').innerText = mode === 'login' ? 'Masuk Sekarang' : 'Buat Akun Baru';
};

window.prosesAuth = async () => {
  const email = document.getElementById('authEmail').value.trim();
  const pass = document.getElementById('authPass').value;
  const btn = document.getElementById('btnAuth');

  if (!email || pass.length < 6) {
    showToast('Isi email yang valid dan sandi minimal 6 karakter.', 'error');
    return;
  }

  btn.disabled = true;
  btn.innerText = 'Memproses...';

  try {
    if (modeAuth === 'daftar') {
      await createUserWithEmailAndPassword(auth, email, pass);
      showToast('Akun berhasil dibuat!', 'success');
    } else {
      await signInWithEmailAndPassword(auth, email, pass);
      showToast('Selamat datang kembali!', 'success');
    }
  } catch (err) {
    showToast('Gagal: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerText = modeAuth === 'login' ? 'Masuk Sekarang' : 'Buat Akun Baru';
  }
};

window.keluarAkun = () => {
  signOut(auth);
  showToast('Berhasil keluar dari akun.', 'warn');
};

onAuthStateChanged(auth, async (user) => {
  if (user) {
    currentUser = user;
    document.getElementById('authSection').classList.add('hidden');
    document.getElementById('appSection').classList.remove('hidden');
    document.getElementById('userEmailLabel').innerText = user.email;
    document.getElementById('userAvatar').innerText = user.email.charAt(0).toUpperCase();

    const userRef = ref(db, 'users/' + user.uid);
    const snap = await get(userRef);
    if (!snap.exists()) {
      await set(userRef, {
        email: user.email,
        saldo: 0,
        streak: 0,
        lastCheckinTime: 0,
        lastAdTime: 0
      });
    }

    onValue(userRef, (snapshot) => {
      if (snapshot.exists()) {
        userData = snapshot.val();
        renderUI();
      }
    });

    onValue(ref(db, 'user_withdrawals/' + user.uid), (snapshot) => {
      const riwayatBox = document.getElementById('riwayatBox');
      riwayatBox.innerHTML = '';
      if (snapshot.exists()) {
        riwayatBox.innerHTML = '<div style="font-size:12px; font-weight:700; color:#94a3b8; margin-bottom:4px;">Riwayat Pencairan</div>';
        const items = Object.values(snapshot.val()).reverse();
        items.forEach(item => {
          const isDone = item.status === 'Berhasil';
          riwayatBox.innerHTML += `
            <div class="history-row">
              <div class="h-left">
                <strong>${item.metode} • Rp ${item.nominal.toLocaleString('id-ID')}</strong>
                <span>Tujuan: ${item.nomor}</span>
              </div>
              <span class="status-chip ${isDone ? 'done' : ''}">${item.status}</span>
            </div>
          `;
        });
      }
    });
  } else {
    currentUser = null;
    document.getElementById('authSection').classList.remove('hidden');
    document.getElementById('appSection').classList.add('hidden');
  }
});

function renderUI() {
  const saldo = userData.saldo || 0;
  document.getElementById('saldoText').innerText = 'Rp ' + saldo.toLocaleString('id-ID');
  document.getElementById('streakBadge').innerText = `Absen ${userData.streak}/7 Hari`;

  const persen = Math.min(100, Math.round((saldo / 10000) * 100));
  document.getElementById('withdrawProgressFill').style.width = persen + '%';
  document.getElementById('withdrawProgressText').innerText = `${persen}% menuju tarik Rp 10.000`;

  const sekarang = Date.now();
  const sisaCooldown = (userData.lastCheckinTime + SATU_HARI_MS) - sekarang;
  const bisaAbsen = sisaCooldown <= 0 && userData.streak < 7;

  const grid = document.getElementById('checkinGrid');
  grid.innerHTML = '';
  for (let i = 0; i < 7; i++) {
    const div = document.createElement('div');
    let kelas = 'day-card';
    if (i < userData.streak) kelas += ' claimed';
    else if (i === userData.streak && bisaAbsen) kelas += ' active';

    div.className = kelas;
    div.innerHTML = `
      <div class="day-num">${i < userData.streak ? '✓ Selesai' : 'Hari ' + (i + 1)}</div>
      <div class="day-val">+Rp ${HADIAH_HARIAN[i]}</div>
    `;
    grid.appendChild(div);
  }

  const btnCheckin = document.getElementById('btnCheckin');
  if (userData.streak >= 7) {
    btnCheckin.innerText = 'Syarat 7 Hari Absen Terpenuhi';
    btnCheckin.disabled = true;
  } else if (!bisaAbsen) {
    const jamSisa = Math.ceil(sisaCooldown / 3600000);
    btnCheckin.innerText = `Absen Berikutnya dalam ${jamSisa} Jam`;
    btnCheckin.disabled = true;
  } else {
    btnCheckin.innerText = `Klaim Absen Hari ke-${userData.streak + 1} (+Rp ${HADIAH_HARIAN[userData.streak]})`;
    btnCheckin.disabled = false;
  }
}

window.klaimCheckin = async () => {
  if (!currentUser || userData.streak >= 7) return;
  const reward = HADIAH_HARIAN[userData.streak];
  try {
    await update(ref(db, 'users/' + currentUser.uid), {
      saldo: userData.saldo + reward,
      streak: userData.streak + 1,
      lastCheckinTime: serverTimestamp()
    });
    showToast(`Absen berhasil! Saldo nambah +Rp ${reward}`, 'success');
  } catch (e) {
    showToast('Ditolak server: Belum lewat 24 jam dari absen terakhir.', 'error');
  }
};

// MUAT IKLAN MULTITAG MONETAG (ZONA 317259)
function muatIklanBaru() {
  const wadah = document.getElementById('slotIklan');
  if (!wadah) return;
  wadah.innerHTML = '';

  const scriptIklan = document.createElement('script');
  scriptIklan.src = 'https://quge5.com/88/tag.min.js';
  scriptIklan.setAttribute('data-zone', '317259');
  scriptIklan.async = true;
  scriptIklan.setAttribute('data-cfasync', 'false');
  wadah.appendChild(scriptIklan);
}

window.mulaiNonton = () => {
  if (sedangNonton || !currentUser) return;
  sedangNonton = true;
  muatIklanBaru();

  const totalDurasi = Math.floor(Math.random() * 31) + 30;
  let sisaWaktu = totalDurasi;

  const btnNonton = document.getElementById('btnNonton');
  const adStatus = document.getElementById('adStatus');
  const adTimer = document.getElementById('adTimer');
  const adIcon = document.getElementById('adVisualIcon');
  const adBarTrack = document.getElementById('adBarTrack');
  const adProgressBar = document.getElementById('adProgressBar');

  btnNonton.disabled = true;
  btnNonton.innerText = 'Tayangan Berlangsung...';
  adIcon.classList.add('playing');
  adTimer.classList.remove('hidden');
  adBarTrack.classList.remove('hidden');
  adTimer.innerText = sisaWaktu + 's';
  adProgressBar.style.width = '0%';
  adStatus.innerText = 'Tetap di layar ini sampai hitungan selesai.';

  intervalIklan = setInterval(async () => {
    if (document.hidden) {
      adStatus.innerText = 'Timer dijeda sementara karena kamu keluar dari tab.';
      return;
    }
    adStatus.innerText = 'Tetap di layar ini sampai hitungan selesai.';
    sisaWaktu--;
    adTimer.innerText = sisaWaktu + 's';
    const progressPersen = ((totalDurasi - sisaWaktu) / totalDurasi) * 100;
    adProgressBar.style.width = progressPersen + '%';

    if (sisaWaktu <= 0) {
      clearInterval(intervalIklan);
      try {
        await update(ref(db, 'users/' + currentUser.uid), {
          saldo: userData.saldo + 50,
          lastAdTime: serverTimestamp()
        });
        showToast('Tayangan selesai! Saldo +Rp 50 masuk.', 'success');
        adStatus.innerText = 'Klaim berhasil! Siap memutar tayangan berikutnya.';
      } catch (e) {
        showToast('Klaim ditolak server: Terdeteksi terlalu cepat.', 'error');
        adStatus.innerText = 'Gagal memverifikasi waktu tayang di server.';
      }
      sedangNonton = false;
      btnNonton.disabled = false;
      btnNonton.innerText = 'Tonton Iklan Lagi (+Rp 50)';
      adIcon.classList.remove('playing');
      adTimer.classList.add('hidden');
      adBarTrack.classList.add('hidden');
    }
  }, 1000);
};

window.ajukanPenarikan = async () => {
  if (!currentUser) return;
  const metode = document.getElementById('metodeTarik').value;
  const nomor = document.getElementById('nomorTujuan').value.trim();
  const nominal = parseInt(document.getElementById('nominalTarik').value);

  if (userData.streak < 7) {
    showToast(`Penarikan terkunci! Absen kamu baru ${userData.streak}/7 hari.`, 'warn');
    return;
  }
  if (nomor.length < 9) {
    showToast('Masukkan nomor HP E-Wallet yang valid.', 'error');
    return;
  }
  if (userData.saldo < nominal) {
    showToast(`Saldo belum cukup untuk tarik Rp ${nominal.toLocaleString('id-ID')}.`, 'error');
    return;
  }

  try {
    await update(ref(db, 'users/' + currentUser.uid), {
      saldo: userData.saldo - nominal
    });
    await push(ref(db, 'user_withdrawals/' + currentUser.uid), {
      metode,
      nomor,
      nominal,
      status: 'Diproses',
      createdAt: serverTimestamp()
    });
    document.getElementById('nomorTujuan').value = '';
    showToast(`Pengajuan tarik Rp ${nominal.toLocaleString('id-ID')} ke ${metode} berhasil!`, 'success');
  } catch (e) {
    showToast('Pengajuan ditolak server: ' + e.message, 'error');
  }
};

// AUTO-HIDE SPLASH SCREEN
function tutupSplash() {
  const splash = document.getElementById('splashScreen');
  if (splash) {
    setTimeout(() => {
      splash.classList.add('hide');
      setTimeout(() => splash.remove(), 480);
    }, 2200);
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', tutupSplash);
} else {
  tutupSplash();
      }
      
