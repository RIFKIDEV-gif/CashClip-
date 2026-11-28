import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getDatabase, ref, onValue, update } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";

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

// GANTI DENGAN UID AKUN ADMIN KAMU DARI MENU AUTHENTICATION FIREBASE
const ADMIN_UID = "ISI_UID_ADMIN_KAMU";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

let filterAktif = 'Diproses';
let semuaPengajuan = [];
let mapEmailUser = {};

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
  }, 3000);
};

window.loginAdmin = async () => {
  const email = document.getElementById('adminEmail').value.trim();
  const pass = document.getElementById('adminPass').value;
  const btn = document.getElementById('btnAdminLogin');

  if (!email || !pass) {
    showToast('Isi email dan kata sandi admin dulu.', 'error');
    return;
  }

  btn.disabled = true;
  btn.innerText = 'Memeriksa akses...';

  try {
    await signInWithEmailAndPassword(auth, email, pass);
  } catch (err) {
    showToast('Gagal masuk: ' + err.message, 'error');
    btn.disabled = false;
    btn.innerText = 'Masuk ke Panel Admin';
  }
};

window.logoutAdmin = () => {
  signOut(auth);
  showToast('Keluar dari panel admin.', 'warn');
};

onAuthStateChanged(auth, (user) => {
  const btn = document.getElementById('btnAdminLogin');
  btn.disabled = false;
  btn.innerText = 'Masuk ke Panel Admin';

  if (user) {
    if (user.uid !== ADMIN_UID) {
      showToast('Akses ditolak! Akun ini bukan admin.', 'error');
      signOut(auth);
      return;
    }

    document.getElementById('adminAuthSection').classList.add('hidden');
    document.getElementById('adminAppSection').classList.remove('hidden');
    document.getElementById('adminEmailLabel').innerText = user.email;

    mulaiPantauDatabase();
  } else {
    document.getElementById('adminAuthSection').classList.remove('hidden');
    document.getElementById('adminAppSection').classList.add('hidden');
  }
});

function mulaiPantauDatabase() {
  onValue(ref(db, 'users'), (snapshot) => {
    mapEmailUser = {};
    if (snapshot.exists()) {
      const users = snapshot.val();
      Object.keys(users).forEach(uid => {
        mapEmailUser[uid] = users[uid].email || uid;
      });
    }
    renderDaftar();
  });

  onValue(ref(db, 'user_withdrawals'), (snapshot) => {
    semuaPengajuan = [];
    if (snapshot.exists()) {
      const dataPerUser = snapshot.val();
      Object.keys(dataPerUser).forEach(uid => {
        const transaksiUser = dataPerUser[uid];
        Object.keys(transaksiUser).forEach(pushId => {
          semuaPengajuan.push({
            uid,
            pushId,
            ...transaksiUser[pushId]
          });
        });
      });
    }
    semuaPengajuan.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    renderDaftar();
  });
}

window.setFilter = (status) => {
  filterAktif = status;
  document.getElementById('tabDiproses').classList.toggle('active', status === 'Diproses');
  document.getElementById('tabBerhasil').classList.toggle('active', status === 'Berhasil');
  document.getElementById('tabSemua').classList.toggle('active', status === 'Semua');
  renderDaftar();
};

function renderDaftar() {
  let totalPending = 0;
  let jumlahPending = 0;
  let totalDone = 0;

  semuaPengajuan.forEach(item => {
    if (item.status === 'Diproses') {
      totalPending += item.nominal;
      jumlahPending++;
    } else if (item.status === 'Berhasil') {
      totalDone += item.nominal;
    }
  });

  document.getElementById('statPending').innerText = 'Rp ' + totalPending.toLocaleString('id-ID');
  document.getElementById('statDone').innerText = 'Rp ' + totalDone.toLocaleString('id-ID');
  document.getElementById('countBadge').innerText = `${jumlahPending} Antrean`;

  const listEl = document.getElementById('withdrawalList');
  const hasilFilter = semuaPengajuan.filter(item => {
    if (filterAktif === 'Semua') return true;
    return item.status === filterAktif;
  });

  if (hasilFilter.length === 0) {
    listEl.innerHTML = `<div class="empty-state">Belum ada data penarikan di kategori "${filterAktif}".</div>`;
    return;
  }

  listEl.innerHTML = '';
  hasilFilter.forEach(item => {
    const emailUser = mapEmailUser[item.uid] || item.uid;
    const waktu = item.createdAt ? new Date(item.createdAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '-';
    const isDone = item.status === 'Berhasil';

    listEl.innerHTML += `
      <div class="wd-card">
        <div class="wd-top">
          <span class="wd-nominal">${item.metode} • Rp ${item.nominal.toLocaleString('id-ID')}</span>
          <span class="status-chip ${isDone ? 'done' : ''}">${item.status}</span>
        </div>
        <div class="wd-info">
          Nomor Tujuan: <strong>${item.nomor}</strong><br>
          Akun: ${emailUser}<br>
          Waktu: ${waktu}
        </div>
        <div class="wd-actions">
          <button class="btn-copy" onclick="salinNomor('${item.nomor}')">Salin Nomor</button>
          ${isDone
            ? `<button class="btn-copy" disabled style="opacity:0.5;">Sudah Ditransfer</button>`
            : `<button class="btn-acc" onclick="tandaiBerhasil('${item.uid}', '${item.pushId}')">Tandai Berhasil</button>`
          }
        </div>
      </div>
    `;
  });
}

window.salinNomor = (nomor) => {
  navigator.clipboard.writeText(nomor);
  showToast(`Nomor ${nomor} disalin!`, 'success');
};

window.tandaiBerhasil = async (uid, pushId) => {
  try {
    await update(ref(db, `user_withdrawals/${uid}/${pushId}`), {
      status: 'Berhasil'
    });
    showToast('Status diubah jadi Berhasil!', 'success');
  } catch (err) {
    showToast('Gagal ubah status: ' + err.message, 'error');
  }
};
