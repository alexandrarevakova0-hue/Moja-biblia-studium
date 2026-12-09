import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const statusEl = document.getElementById('cloudStatus');
const loginBtn = document.getElementById('googleLogin');
const setStatus = (message) => { if (statusEl) statusEl.textContent = message; };

try {
  const { firebaseConfig } = await import('./firebase-config.js');
  if (!firebaseConfig || !firebaseConfig.apiKey || firebaseConfig.apiKey.startsWith('DOPLN_')) {
    setStatus('Google synchronizácia ešte nie je nastavená.');
  } else {
    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);
    const db = getFirestore(app);
    const provider = new GoogleAuthProvider();
    let currentUser = null;
    let saveTimer = null;

    const readLocal = () => ({
      notes: JSON.parse(localStorage.getItem('mb_notes') || '{}'),
      read: JSON.parse(localStorage.getItem('mb_read') || '{}'),
      fav: JSON.parse(localStorage.getItem('mb_fav') || '[]'),
      plan: JSON.parse(localStorage.getItem('mb_plan') || '[]')
    });
    const writeLocal = (state) => {
      for (const key of ['notes', 'read', 'fav', 'plan']) {
        if (state[key] !== undefined) localStorage.setItem('mb_' + key, JSON.stringify(state[key]));
      }
    };
    const stateRef = () => doc(db, 'users', currentUser.uid, 'appData', 'state');

    window.queueCloudSync = () => {
      if (!currentUser) return;
      clearTimeout(saveTimer);
      setStatus('Ukladám zmeny do cloudu…');
      saveTimer = setTimeout(async () => {
        try {
          await setDoc(stateRef(), { ...readLocal(), updatedAt: serverTimestamp() }, { merge: true });
          setStatus('Synchronizované s Google účtom.');
        } catch (error) {
          console.error(error);
          setStatus('Synchronizácia sa nepodarila. Skontroluj internet a pravidlá Firestore.');
        }
      }, 700);
    };

    window.googleBibliaSignIn = async () => {
      try {
        await signInWithPopup(auth, provider);
      } catch (error) {
        console.error(error);
        setStatus('Prihlásenie sa nepodarilo: ' + (error.message || error.code));
      }
    };

    onAuthStateChanged(auth, async (user) => {
      currentUser = user;
      if (!user) {
        setStatus('Nie si prihlásený/á. Údaje sa ukladajú v tomto zariadení.');
        if (loginBtn) loginBtn.textContent = 'Prihlásiť sa cez Google';
        return;
      }
      if (loginBtn) loginBtn.textContent = 'Prihlásený/á: ' + (user.displayName || user.email || 'Google');
      setStatus('Načítavam tvoje údaje…');
      try {
        const snap = await getDoc(stateRef());
        const local = readLocal();
        if (snap.exists()) {
          const cloud = snap.data();
          const merged = {
            notes: { ...(cloud.notes || {}), ...local.notes },
            read: { ...(cloud.read || {}), ...local.read },
            fav: [...new Set([...(cloud.fav || []), ...local.fav])],
            plan: [...new Set([...(cloud.plan || []), ...local.plan])]
          };
          writeLocal(merged);
        }
        await setDoc(stateRef(), { ...readLocal(), updatedAt: serverTimestamp() }, { merge: true });
        setStatus('Synchronizované s Google účtom: ' + (user.email || ''));
      } catch (error) {
        console.error(error);
        setStatus('Cloud sa nepodarilo načítať. Skontroluj Firestore a jeho pravidlá.');
      }
    });
  }
} catch (error) {
  console.error(error);
  setStatus('Chýba firebase-config.js alebo nastavenie Firebase.');
}
