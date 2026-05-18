import React, { useState, useEffect, useRef } from 'react';
import { 
  Trophy, 
  User, 
  Crown, 
  Plus, 
  Minus, 
  Shield, 
  LogOut, 
  Car, 
  Flame, 
  Upload, 
  Settings, 
  Check, 
  Lock,
  Eye,
  EyeOff,
  AlertTriangle,
  MessageSquare,
  Send,
  Newspaper,
  Trash2,
  Calendar
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInAnonymously,
  signInWithCustomToken,
  onAuthStateChanged, 
  signOut 
} from 'firebase/auth';
import { 
  getFirestore, 
  doc, 
  setDoc, 
  getDoc,
  collection, 
  onSnapshot, 
  updateDoc,
  deleteDoc
} from 'firebase/firestore';

// --- API configuration ---
const apiKey = ""; // Dynamically supplied by runtime

// ==========================================
// FIREBASE CONFIGURATION (UPDATED WITH YOUR LIVE KEYS)
// ==========================================
const firebaseConfig = typeof __firebase_config !== 'undefined' 
  ? JSON.parse(__firebase_config) 
  : {
      apiKey: "AIzaSyAzTSNBYOMPcY9q8A-w20Wh0sHfDSZWb0E",
      authDomain: "ogs-forza-leaderboard-app.firebaseapp.com",
      projectId: "ogs-forza-leaderboard-app",
      storageBucket: "ogs-forza-leaderboard-app.firebasestorage.app",
      messagingSenderId: "318945326938",
      appId: "1:318945326938:web:d93e12f3d0aa4a5228a563"
    };

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'ogs-forza-6-leaderboard';

// ==========================================
// CLIENT-SIDE IMAGE COMPRESSION HELPER
// ==========================================
const compressImage = (file, maxWidth = 400) => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = maxWidth / img.width;
        canvas.width = maxWidth;
        canvas.height = img.height * scale;
        
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        
        // Output lightweight JPEG format
        const compressedBase64 = canvas.toDataURL('image/jpeg', 0.7);
        resolve(compressedBase64);
      };
    };
  });
};

export default function App() {
  // --- Auth & Profile State ---
  const [user, setUser] = useState(null);
  const [myDriverProfile, setMyDriverProfile] = useState(null);
  
  // --- Authentication Screen Controls ---
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [authError, setAuthError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  // --- Registration / Credentials Inputs ---
  const [gamertagInput, setGamertagInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [mottoInput, setMottoInput] = useState('');
  const [aboutInput, setAboutInput] = useState('');
  const [carPhotoBase64, setCarPhotoBase64] = useState('');

  // --- Local Driver Session ---
  const [currentDriverId, setCurrentDriverId] = useState(null);

  // --- UI Layout States ---
  const [activeTab, setActiveTab] = useState('leaderboard'); // 'leaderboard' | 'pit-lane' | 'news'
  const [leaderboard, setLeaderboard] = useState([]);
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [editMotto, setEditMotto] = useState('');
  const [editAbout, setEditAbout] = useState('');
  const [editCarPhoto, setEditCarPhoto] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // --- Admin States ---
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminPin, setAdminPin] = useState('');
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [adminError, setAdminError] = useState('');

  // --- Pit Lane Chat States ---
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const chatBottomRef = useRef(null);

  // --- News States ---
  const [newsArticles, setNewsArticles] = useState([]);
  const [newsTitle, setNewsTitle] = useState('');
  const [newsContent, setNewsContent] = useState('');
  const [newsImage, setNewsImage] = useState('');
  const [publishingNews, setPublishingNews] = useState(false);

  // ==========================================
  // EFFECT 1: MANDATORY ANONYMOUS AUTH FIRST (RULE 3)
  // ==========================================
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error("Authentication setup failed:", err);
        if (err.code === 'auth/operation-not-allowed') {
          setAuthError("Anonymous authentication is disabled in your Firebase console. Go to Authentication -> Sign-in method and enable 'Anonymous'.");
        } else {
          setAuthError(`Firebase Auth Error: ${err.message}`);
        }
      }
    };
    initAuth();

    const unsubscribe = onAuthStateChanged(auth, (usr) => {
      setUser(usr);
    });
    return () => unsubscribe();
  }, []);

  // ==========================================
  // EFFECT 2: LOCAL STORAGE SESSION RESCUE
  // ==========================================
  useEffect(() => {
    const savedDriver = localStorage.getItem('ogs_forza_driver_id');
    if (savedDriver) {
      setCurrentDriverId(savedDriver);
    }
  }, []);

  // ==========================================
  // EFFECT 3: FIRESTORE LEADERBOARD SYNC (RULE 3 COMPLIANT)
  // ==========================================
  useEffect(() => {
    if (!user) return; // Strict Rule 3 guard!

    const leaderboardCol = collection(db, 'artifacts', appId, 'public', 'data', 'drivers');

    const unsubscribe = onSnapshot(
      leaderboardCol,
      (snapshot) => {
        const driversList = [];
        snapshot.forEach((doc) => {
          driversList.push({ id: doc.id, ...doc.data() });
        });
        
        // Sort locally by high score
        driversList.sort((a, b) => (b.score || 0) - (a.score || 0));
        setLeaderboard(driversList);

        // Keep active local driver session in sync
        if (currentDriverId) {
          const myDoc = driversList.find(d => d.id === currentDriverId);
          if (myDoc) {
            setMyDriverProfile(myDoc);
          }
        }
      },
      (error) => {
        console.error("Firestore loading failure:", error);
        if (error.code === 'permission-denied') {
          setAuthError("Firestore permission denied. Ensure Cloud Firestore rules are set to Test Mode or allow read/write access.");
        }
      }
    );

    return () => unsubscribe();
  }, [user, currentDriverId]);

  // ==========================================
  // EFFECT 4: PIT LANE REAL-TIME CHAT SYNC
  // ==========================================
  useEffect(() => {
    if (!user || activeTab !== 'pit-lane') return;

    const chatCol = collection(db, 'artifacts', appId, 'public', 'data', 'chat');

    const unsubscribe = onSnapshot(
      chatCol,
      (snapshot) => {
        const messages = [];
        snapshot.forEach((doc) => {
          messages.push({ id: doc.id, ...doc.data() });
        });

        // Sort locally by chronological timestamp
        messages.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
        setChatMessages(messages);
        
        // Scroll to the newest message
        setTimeout(() => {
          chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 100);
      },
      (error) => {
        console.error("Failed to load chat:", error);
      }
    );

    return () => unsubscribe();
  }, [user, activeTab]);

  // ==========================================
  // EFFECT 5: CHAMPIONSHIP NEWS ARTICLES SYNC
  // ==========================================
  useEffect(() => {
    if (!user || activeTab !== 'news') return;

    const newsCol = collection(db, 'artifacts', appId, 'public', 'data', 'news');

    const unsubscribe = onSnapshot(
      newsCol,
      (snapshot) => {
        const articles = [];
        snapshot.forEach((doc) => {
          articles.push({ id: doc.id, ...doc.data() });
        });

        // Sort locally by publication date (newest first)
        articles.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        setNewsArticles(articles);
      },
      (error) => {
        console.error("Failed to load news articles:", error);
      }
    );

    return () => unsubscribe();
  }, [user, activeTab]);

  // ==========================================
  // HANDLER: ADMIN PANEL ACCESS VERIFICATION
  // ==========================================
  const handleVerifyAdmin = (e) => {
    e.preventDefault();
    if (adminPin === "OGSFORZA1") {
      setIsAdmin(true);
      setShowAdminModal(false);
      setAdminPin('');
      setAdminError('');
    } else {
      setAdminError('Invalid access password.');
    }
  };

  // ==========================================
  // ACTION: PLAYER REGISTRATION (SIGN UP VIA FIRESTORE REGISTRY)
  // ==========================================
  const handleRegisterDriver = async (e) => {
    e.preventDefault();
    setAuthError('');
    
    const gamertagTrimmed = gamertagInput.trim();
    const gamertagKey = gamertagTrimmed.toLowerCase().replace(/[^a-z0-9]/g, '');

    if (!gamertagTrimmed) {
      setAuthError('Gamertag is required.');
      return;
    }
    if (passwordInput.length < 6) {
      setAuthError('Account security password must be at least 6 characters.');
      return;
    }

    setAuthLoading(true);
    try {
      // Step 1: Ensure gamertag registration claim does not exist
      const claimRef = doc(db, 'artifacts', appId, 'public', 'data', 'gamertags', gamertagKey);
      const claimSnap = await getDoc(claimRef);

      if (claimSnap.exists()) {
        setAuthError('This Gamertag is already registered. Try signing in!');
        setAuthLoading(false);
        return;
      }

      // Step 2: Write account registry securely to public paths
      const driverId = `driver_${gamertagKey}_${Math.random().toString(36).substr(2, 9)}`;

      await setDoc(claimRef, {
        gamertag: gamertagTrimmed,
        password: passwordInput,
        driverId: driverId
      });

      // Step 3: Write initial standings document
      const driverDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'drivers', driverId);
      await setDoc(driverDocRef, {
        gamertag: gamertagTrimmed,
        motto: mottoInput.trim() || "Apex bound.",
        aboutMe: aboutInput.trim() || "Championship competitor.",
        carPhoto: carPhotoBase64 || "",
        score: 0,
        registeredAt: new Date().toISOString()
      });

      // Step 4: Save session locally
      localStorage.setItem('ogs_forza_driver_id', driverId);
      setCurrentDriverId(driverId);

      // Clean inputs
      setGamertagInput('');
      setPasswordInput('');
      setMottoInput('');
      setAboutInput('');
      setCarPhotoBase64('');
    } catch (err) {
      console.error("Driver registration failed:", err);
      if (err.code === 'permission-denied') {
        setAuthError('Firestore database permission denied. Please go to your Firebase Console -> Cloud Firestore -> Rules, and change them to allow read/write access (or "Test Mode").');
      } else {
        setAuthError(`Registration Error: ${err.message || err}`);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  // ==========================================
  // ACTION: PLAYER AUTHENTICATION (SIGN IN VIA FIRESTORE VERIFICATION)
  // ==========================================
  const handleSignInDriver = async (e) => {
    e.preventDefault();
    setAuthError('');

    const gamertagTrimmed = gamertagInput.trim();
    const gamertagKey = gamertagTrimmed.toLowerCase().replace(/[^a-z0-9]/g, '');

    if (!gamertagTrimmed || !passwordInput) {
      setAuthError('Please enter both your Gamertag and Password.');
      return;
    }

    setAuthLoading(true);
    try {
      const claimRef = doc(db, 'artifacts', appId, 'public', 'data', 'gamertags', gamertagKey);
      const claimSnap = await getDoc(claimRef);

      if (!claimSnap.exists()) {
        setAuthError('Gamertag not found. Please register as a new driver!');
        setAuthLoading(false);
        return;
      }

      const claimData = claimSnap.data();
      if (claimData.password !== passwordInput) {
        setAuthError('Incorrect password. Please verify your credentials.');
        setAuthLoading(false);
        return;
      }

      // Credentials verified successfully
      localStorage.setItem('ogs_forza_driver_id', claimData.driverId);
      setCurrentDriverId(claimData.driverId);
      
      // Clean inputs
      setGamertagInput('');
      setPasswordInput('');
    } catch (err) {
      console.error("Driver sign in failed:", err);
      if (err.code === 'permission-denied') {
        setAuthError('Firestore database permission denied. Check your Cloud Firestore database Security Rules.');
      } else {
        setAuthError(`Sign-In Error: ${err.message || err}`);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  // ==========================================
  // ACTION: SIGN OUT
  // ==========================================
  const handleSignOut = () => {
    localStorage.removeItem('ogs_forza_driver_id');
    setCurrentDriverId(null);
    setMyDriverProfile(null);
  };

  // ==========================================
  // ACTION: COMPRESS CAR PHOTO ON UPLOAD
  // ==========================================
  const handleCarPhotoUpload = async (e, type = 'register') => {
    const file = e.target.files[0];
    if (!file) return;

    const compressed = await compressImage(file, 400);
    if (type === 'register') {
      setCarPhotoBase64(compressed);
    } else if (type === 'edit') {
      setEditCarPhoto(compressed);
    } else if (type === 'news') {
      setNewsImage(compressed);
    }
  };

  // ==========================================
  // ACTION: SAVE PROFILE UPDATES
  // ==========================================
  const handleSaveProfileUpdates = async () => {
    if (!currentDriverId || !myDriverProfile) return;
    setSavingProfile(true);
    try {
      const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'drivers', currentDriverId);
      await updateDoc(docRef, {
        motto: editMotto,
        aboutMe: editAbout,
        carPhoto: editCarPhoto || myDriverProfile.carPhoto || ""
      });
      setIsEditProfileOpen(false);
    } catch (err) {
      console.error("Error saving profile changes:", err);
    } finally {
      setSavingProfile(false);
    }
  };

  // ==========================================
  // ACTION: OPEN EDIT PROFILE MODAL
  // ==========================================
  const openEditProfileModal = () => {
    if (!myDriverProfile) return;
    setEditMotto(myDriverProfile.motto || '');
    setEditAbout(myDriverProfile.aboutMe || '');
    setEditCarPhoto(myDriverProfile.carPhoto || '');
    setIsEditProfileOpen(true);
  };

  // ==========================================
  // ACTION: SCORE MANIPULATION (BY 1 POINT)
  // ==========================================
  const handleAdjustScore = async (driverId, currentScore, change) => {
    if (!isAdmin) return;
    try {
      const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'drivers', driverId);
      const newScore = Math.max(0, (currentScore || 0) + change);
      await updateDoc(docRef, { score: newScore });
    } catch (err) {
      console.error("Failed to update score:", err);
    }
  };

  // ==========================================
  // ACTION: SEND PIT LANE CHAT MESSAGE
  // ==========================================
  const handleSendChatMessage = async (e) => {
    e.preventDefault();
    if (!chatInput.trim() || !myDriverProfile || sendingMessage) return;

    setSendingMessage(true);
    const messageId = `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const msgRef = doc(db, 'artifacts', appId, 'public', 'data', 'chat', messageId);

    try {
      await setDoc(msgRef, {
        driverId: currentDriverId,
        gamertag: myDriverProfile.gamertag,
        message: chatInput.trim(),
        carPhoto: myDriverProfile.carPhoto || "",
        timestamp: new Date().toISOString(),
        role: isAdmin ? "admin" : "member"
      });
      setChatInput('');
    } catch (err) {
      console.error("Chat sending failed:", err);
    } finally {
      setSendingMessage(false);
    }
  };

  // ==========================================
  // ACTION: DELETE CHAT MESSAGE (MODERATION)
  // ==========================================
  const handleDeleteChatMessage = async (msgId) => {
    if (!isAdmin) return;
    try {
      const msgDoc = doc(db, 'artifacts', appId, 'public', 'data', 'chat', msgId);
      await deleteDoc(msgDoc);
    } catch (err) {
      console.error("Moderation failure:", err);
    }
  };

  // ==========================================
  // ACTION: PUBLISH CHAMPIONSHIP NEWS ARTICLE
  // ==========================================
  const handlePublishNews = async (e) => {
    e.preventDefault();
    if (!newsTitle.trim() || !newsContent.trim() || !isAdmin || publishingNews) return;

    setPublishingNews(true);
    const articleId = `news_${Date.now()}`;
    const articleRef = doc(db, 'artifacts', appId, 'public', 'data', 'news', articleId);

    try {
      await setDoc(articleRef, {
        title: newsTitle.trim(),
        content: newsContent.trim(),
        image: newsImage || "",
        createdAt: new Date().toISOString()
      });
      setNewsTitle('');
      setNewsContent('');
      setNewsImage('');
    } catch (err) {
      console.error("Failed to publish article:", err);
    } finally {
      setPublishingNews(false);
    }
  };

  // ==========================================
  // ACTION: DELETE NEWS ARTICLE
  // ==========================================
  const handleDeleteNews = async (articleId) => {
    if (!isAdmin) return;
    try {
      const articleDoc = doc(db, 'artifacts', appId, 'public', 'data', 'news', articleId);
      await deleteDoc(articleDoc);
    } catch (err) {
      console.error("Failed to delete article:", err);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-rose-500 selection:text-white">
      {/* HEADER SECTION */}
      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-gradient-to-tr from-rose-600 to-orange-500 p-2.5 rounded-xl shadow-lg shadow-rose-950/30">
              <Flame className="w-6 h-6 text-white animate-pulse" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black uppercase tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-white via-slate-200 to-slate-400">
                OGS FORZA 6 SEASON 1
              </h1>
              <div className="flex items-center gap-1.5 text-xs text-rose-500 font-bold uppercase tracking-widest mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping"></span>
                LIVE CHAMPIONSHIP DATA
              </div>
            </div>
          </div>

          {/* Nav, Discord, & Auth status */}
          <div className="flex items-center gap-3 flex-wrap">
            {myDriverProfile && (
              <div className="flex items-center gap-2 bg-slate-800/80 px-3 py-1.5 rounded-lg border border-slate-700/50">
                <Car className="w-4 h-4 text-rose-400" />
                <span className="font-bold text-sm text-rose-300">@{myDriverProfile.gamertag}</span>
                <span className="bg-slate-900 text-yellow-400 text-xs px-2 py-0.5 rounded font-black">
                  {myDriverProfile.score || 0} pts
                </span>
              </div>
            )}

            {/* Subtle Custom Discord Link */}
            <a 
              href="https://discord.gg/d3NZSQqj8"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 text-xs bg-[#5865F2]/10 hover:bg-[#5865F2]/25 text-[#5865F2] hover:text-[#7289da] transition px-3 py-1.5 rounded-lg border border-[#5865F2]/20 font-bold"
              title="Join OGS Discord Server"
            >
              <svg className="w-4 h-4 fill-current" viewBox="0 0 127.14 96.36" xmlns="http://www.w3.org/2000/svg">
                <path d="M107.7,8.07A105.15,105.15,0,0,0,77.26,0a77.19,77.19,0,0,0-3.3,6.83A96.67,96.67,0,0,0,53.22,6.83,77.19,77.19,0,0,0,49.88,0,105.15,105.15,0,0,0,19.44,8.07C3.66,31.58-1.86,54.65,1,77.53A105.73,105.73,0,0,0,32,96.36a77.7,77.7,0,0,0,6.63-10.85,68.43,68.43,0,0,1-10.5-5c.89-.65,1.76-1.34,2.58-2.07a75.14,75.14,0,0,0,73.18,0c.82.73,1.69,1.42,2.58,2.07a68.43,68.43,0,0,1-10.5,5A77.7,77.7,0,0,0,112,96.36,105.73,105.73,0,0,0,143,77.53C146.4,49.72,138.45,26.79,107.7,8.07ZM42.45,65.69C36.18,65.69,31,60,31,53S36.18,40.36,42.45,40.36,53.83,46,53.83,53,48.72,65.69,42.45,65.69Zm42.24,0C78.41,65.69,73.24,60,73.24,53S78.41,40.36,84.69,40.36,96.07,46,96.07,53,91,65.69,84.69,65.69Z" />
              </svg>
              <span>Discord</span>
            </a>

            {currentDriverId && (
              <button
                onClick={handleSignOut}
                className="flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-rose-950/30 hover:text-rose-400 transition px-3 py-1.5 rounded-lg border border-slate-700/80 text-slate-300 font-bold uppercase"
                title="Log Out of your Driver Account"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Exit</span>
              </button>
            )}

            {isAdmin ? (
              <span className="flex items-center gap-1.5 bg-rose-950/50 border border-rose-800 text-rose-300 text-xs px-3 py-1.5 rounded-lg font-bold">
                <Shield className="w-3.5 h-3.5" />
                ADMIN ACTIVE
              </span>
            ) : (
              <button 
                onClick={() => setShowAdminModal(true)}
                className="flex items-center gap-2 text-xs bg-slate-800 hover:bg-slate-700 hover:text-white transition px-3 py-1.5 rounded-lg border border-slate-700/80 text-slate-300 font-bold uppercase tracking-wider"
              >
                {/* Custom Piston Vector Icon */}
                <svg className="w-4.5 h-4.5 text-rose-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <g transform="rotate(-45 12 12)">
                    <rect x="9.5" y="1" width="5" height="4" rx="0.5" fill="currentColor" stroke="none" />
                    <line x1="12" y1="5" x2="12" y2="17" />
                    <circle cx="12" cy="18" r="2.2" fill="none" />
                    <circle cx="12" cy="18" r="0.7" fill="currentColor" stroke="none" />
                  </g>
                  <g transform="rotate(45 12 12)">
                    <rect x="9.5" y="1" width="5" height="4" rx="0.5" fill="currentColor" stroke="none" />
                    <line x1="12" y1="5" x2="12" y2="17" />
                    <circle cx="12" cy="18" r="2.2" fill="none" />
                    <circle cx="12" cy="18" r="0.7" fill="currentColor" stroke="none" />
                  </g>
                </svg>
                <span>ADMIN</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* CORE GRID CONTAINER */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-8 flex flex-col justify-center">
        
        {/* ==========================================
            UNAUTHENTICATED GATE: LOGIN / REGISTER PANEL
            ========================================== */}
        {!currentDriverId ? (
          <div className="max-w-md w-full mx-auto bg-slate-900 border border-slate-800/80 rounded-2xl overflow-hidden shadow-2xl py-8 px-6 sm:px-8 space-y-6 my-10 bg-gradient-to-b from-slate-900 to-slate-950">
            <div className="text-center space-y-2">
              <div className="inline-flex bg-rose-500/10 p-3 rounded-full border border-rose-500/20 mb-1">
                <Flame className="w-8 h-8 text-rose-500 animate-pulse" />
              </div>
              <h2 className="text-2xl font-black uppercase tracking-wider text-white">
                OGS Forza 6 Championship
              </h2>
              <p className="text-xs text-slate-400">
                Log in to check standings, access the Pit Lane chat, or register a new Gamertag account.
              </p>
            </div>

            {/* TAB SELECTION */}
            <div className="flex border-b border-slate-800 bg-slate-950 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => { setAuthMode('login'); setAuthError(''); }}
                className={`flex-1 py-2 text-xs font-black uppercase tracking-wider rounded-lg transition-all ${
                  authMode === 'login'
                    ? 'bg-rose-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => { setAuthMode('register'); setAuthError(''); }}
                className={`flex-1 py-2 text-xs font-black uppercase tracking-wider rounded-lg transition-all ${
                  authMode === 'register'
                    ? 'bg-rose-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Register Driver
              </button>
            </div>

            {/* ERROR SUMMARY & TROUBLESHOOTING CARD */}
            {authError && (
              <div className="bg-rose-950/40 border border-rose-900/60 rounded-xl p-4 flex flex-col gap-2">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5 animate-bounce" />
                  <p className="text-xs text-rose-300 font-bold leading-relaxed">Action Required</p>
                </div>
                <p className="text-xs text-rose-200/90 leading-relaxed font-mono bg-slate-950/60 p-2.5 rounded border border-rose-950 mt-1">
                  {authError}
                </p>
                <div className="text-[10px] text-slate-400 leading-relaxed mt-2 border-t border-rose-900/30 pt-2">
                  <span className="font-bold text-rose-400">Owner Setup Help:</span> Make sure your own Firebase Console is fully configured. Enable <strong>Anonymous</strong> sign-in under Auth, and configure your <strong>Firestore Rules</strong> to test-mode or allow read/write.
                </div>
              </div>
            )}

            {/* REGISTER & SIGN-UP FORMS */}
            <form onSubmit={authMode === 'login' ? handleSignInDriver : handleRegisterDriver} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Gamertag *
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-slate-600 text-sm font-bold">@</span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. ForzaMaster99"
                    value={gamertagInput}
                    onChange={(e) => setGamertagInput(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-rose-500 rounded-xl pl-8 pr-4 py-2.5 text-sm text-white placeholder-slate-700 outline-none transition font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Championship Password *
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="Min. 6 characters"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-rose-500 rounded-xl pl-4 pr-10 py-2.5 text-sm text-white placeholder-slate-700 outline-none transition font-semibold"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-3 text-slate-500 hover:text-slate-300 transition"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* ADDITIONAL REGISTRATION FIELDS */}
              {authMode === 'register' && (
                <div className="space-y-4 pt-2 border-t border-slate-800/60 mt-4">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-rose-500">
                    Profile Bio Setup (Optional)
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      Driver Motto
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Redline is my lifeline."
                      value={mottoInput}
                      onChange={(e) => setMottoInput(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 focus:border-rose-500 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-700 outline-none transition"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      About Me & Biography
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Describe your Forza racing legacy, favored performance builds..."
                      value={aboutInput}
                      onChange={(e) => setAboutInput(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 focus:border-rose-500 rounded-xl px-4 py-2 text-sm text-white placeholder-slate-700 outline-none transition resize-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      Upload Car Portrait
                    </label>
                    <div className="flex items-center gap-3 bg-slate-950 p-3.5 rounded-xl border border-slate-800">
                      <div className="relative flex items-center justify-center w-20 h-14 bg-slate-900 border border-slate-800 rounded-lg overflow-hidden shrink-0">
                        {carPhotoBase64 ? (
                          <img src={carPhotoBase64} alt="Car Preview" className="w-full h-full object-cover" />
                        ) : (
                          <Car className="w-7 h-7 text-slate-700" />
                        )}
                      </div>
                      <div className="flex-1">
                        <input 
                          type="file" 
                          accept="image/*" 
                          id="car-upload-register" 
                          className="hidden" 
                          onChange={(e) => handleCarPhotoUpload(e, 'register')}
                        />
                        <label 
                          htmlFor="car-upload-register"
                          className="inline-flex items-center gap-2 cursor-pointer bg-slate-800 hover:bg-slate-750 text-slate-200 text-[10px] font-bold uppercase px-3.5 py-1.5 rounded-lg transition"
                        >
                          <Upload className="w-3 h-3" />
                          Choose Photo
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full bg-gradient-to-r from-rose-600 to-orange-600 hover:from-rose-500 hover:to-orange-500 text-white text-xs font-black uppercase tracking-wider py-3.5 rounded-xl transition shadow-lg shadow-rose-950/30 disabled:opacity-50 mt-4"
              >
                {authLoading ? 'Authorizing with OGS Servers...' : authMode === 'login' ? 'Access Standings' : 'Save Driver Credentials'}
              </button>
            </form>
          </div>
        ) : (
          /* ==========================================
              AUTHENTICATED STATE: APP CONTENT DASHBOARD
             ========================================== */
          <>
            {/* TAB SWITCHES */}
            <div className="flex border-b border-slate-800 mb-8 gap-1.5 overflow-x-auto pb-1">
              <button
                onClick={() => { setActiveTab('leaderboard'); setSelectedPlayer(null); }}
                className={`flex items-center gap-2 px-5 py-3 rounded-t-lg font-bold text-sm uppercase transition shrink-0 ${
                  activeTab === 'leaderboard' 
                    ? 'bg-slate-900 border-t-2 border-rose-500 text-white' 
                    : 'text-slate-400 hover:text-white hover:bg-slate-900/40'
                }`}
              >
                <Trophy className="w-4 h-4 text-rose-500" />
                Standings & Driver Profiles
              </button>
              <button
                onClick={() => { setActiveTab('pit-lane'); setSelectedPlayer(null); }}
                className={`flex items-center gap-2 px-5 py-3 rounded-t-lg font-bold text-sm uppercase transition shrink-0 ${
                  activeTab === 'pit-lane' 
                    ? 'bg-slate-900 border-t-2 border-rose-500 text-white' 
                    : 'text-slate-400 hover:text-white hover:bg-slate-900/40'
                }`}
              >
                <MessageSquare className="w-4 h-4 text-rose-400" />
                Pit Lane Chat
              </button>
              <button
                onClick={() => { setActiveTab('news'); setSelectedPlayer(null); }}
                className={`flex items-center gap-2 px-5 py-3 rounded-t-lg font-bold text-sm uppercase transition shrink-0 ${
                  activeTab === 'news' 
                    ? 'bg-slate-900 border-t-2 border-rose-500 text-white' 
                    : 'text-slate-400 hover:text-white hover:bg-slate-900/40'
                }`}
              >
                <Newspaper className="w-4 h-4 text-emerald-400" />
                Championship News
              </button>
            </div>

            {/* TAB 1: LEADERBOARD & DETAIL SLIDEOUT VIEW */}
            {activeTab === 'leaderboard' && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
                
                {/* LEADERBOARD STANDINGS */}
                <div className="lg:col-span-2 space-y-4">
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
                    <div className="p-5 border-b border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 bg-gradient-to-r from-slate-900 to-slate-900/40">
                      <div>
                        <h3 className="font-extrabold text-base uppercase tracking-wider text-slate-200">
                          Standings Registry
                        </h3>
                        <p className="text-xs text-slate-400">
                          Leaderboard ranks recalculate instantly when Admin changes scores. Click a row to view driver bio card.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800">
                        <User className="w-4 h-4 text-rose-500" />
                        <span className="text-xs font-bold text-slate-300">
                          Total Registered: {leaderboard.length}
                        </span>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-800 text-[11px] font-bold text-slate-500 uppercase tracking-widest bg-slate-950/60">
                            <th className="py-3 px-4 text-center">Rank</th>
                            <th className="py-3 px-4">Driver (Gamertag)</th>
                            <th className="py-3 px-4 text-right">Season Score</th>
                            {isAdmin && <th className="py-3 px-4 text-center">Admin Controls</th>}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/40">
                          {leaderboard.length === 0 ? (
                            <tr>
                              <td colSpan={isAdmin ? 4 : 3} className="py-12 text-center text-slate-500 text-sm">
                                <Car className="w-12 h-12 text-slate-800 mx-auto mb-3" />
                                No drivers registered on the starting grid yet.
                              </td>
                            </tr>
                          ) : (
                            leaderboard.map((player, index) => {
                              const isMyProfile = myDriverProfile && myDriverProfile.id === player.id;
                              const isTop3 = index < 3;
                              const medalColors = [
                                'from-yellow-400 to-amber-500 text-slate-950',
                                'from-slate-300 to-slate-400 text-slate-950',
                                'from-amber-600 to-orange-700 text-slate-100'
                              ];

                              return (
                                <tr 
                                  key={player.id}
                                  onClick={() => setSelectedPlayer(player)}
                                  className={`group cursor-pointer transition hover:bg-slate-800/40 ${
                                    selectedPlayer?.id === player.id ? 'bg-slate-800/50' : ''
                                  } ${isMyProfile ? 'bg-rose-950/10 border-l-2 border-rose-500' : ''}`}
                                >
                                  {/* RANK NUM/MEDAL */}
                                  <td className="py-4 px-4 text-center">
                                    {isTop3 ? (
                                      <div className={`w-7 h-7 mx-auto rounded-full bg-gradient-to-br ${medalColors[index]} flex items-center justify-center font-black text-xs shadow`}>
                                        {index + 1}
                                      </div>
                                    ) : (
                                      <span className="text-slate-500 font-bold text-sm">{index + 1}</span>
                                    )}
                                  </td>

                                  {/* DRIVER INFO */}
                                  <td className="py-4 px-4">
                                    <div className="flex items-center gap-3">
                                      {player.carPhoto ? (
                                        <img 
                                          src={player.carPhoto} 
                                          alt="Driver car preview" 
                                          className="w-12 h-8 rounded object-cover border border-slate-700/60"
                                        />
                                      ) : (
                                        <div className="w-12 h-8 bg-slate-950 border border-slate-800 rounded flex items-center justify-center text-slate-700">
                                          <Car className="w-5 h-5" />
                                        </div>
                                      )}
                                      <div>
                                        <div className="font-extrabold text-sm text-slate-100 group-hover:text-rose-400 transition flex items-center gap-1.5">
                                          {player.gamertag}
                                          {index === 0 && <Crown className="w-3.5 h-3.5 text-yellow-400" />}
                                          {isMyProfile && (
                                            <span className="text-[9px] bg-rose-500/20 text-rose-400 border border-rose-500/30 px-1.5 py-0.5 rounded font-black uppercase">
                                              You
                                            </span>
                                          )}
                                        </div>
                                        <div className="text-xs text-slate-500 line-clamp-1 italic max-w-[200px] sm:max-w-[300px]">
                                          "{player.motto}"
                                        </div>
                                      </div>
                                    </div>
                                  </td>

                                  {/* SCORE DISPLAY */}
                                  <td className="py-4 px-4 text-right">
                                    <span className="font-black text-slate-100 text-base tabular-nums bg-slate-950 px-2.5 py-1 rounded border border-slate-800/80">
                                      {player.score || 0}
                                    </span>
                                  </td>

                                  {/* ADMIN OVERLAY SCORE MODIFIER */}
                                  {isAdmin && (
                                    <td className="py-4 px-4" onClick={(e) => e.stopPropagation()}>
                                      <div className="flex items-center justify-center gap-1.5">
                                        <button
                                          title="Subtract 1 Point"
                                          onClick={() => handleAdjustScore(player.id, player.score, -1)}
                                          className="bg-slate-950 border border-slate-800 hover:border-rose-500 text-rose-500 hover:bg-rose-950/20 w-8 h-8 rounded-lg flex items-center justify-center transition"
                                        >
                                          <Minus className="w-4 h-4" />
                                        </button>
                                        <button
                                          title="Add 1 Point"
                                          onClick={() => handleAdjustScore(player.id, player.score, 1)}
                                          className="bg-slate-950 border border-slate-800 hover:border-emerald-500 text-emerald-500 hover:bg-emerald-950/20 w-8 h-8 rounded-lg flex items-center justify-center transition"
                                        >
                                          <Plus className="w-4 h-4" />
                                        </button>
                                      </div>
                                    </td>
                                  )}
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* SELECTION DRIVER CARD PANEL */}
                <div className="lg:col-span-1">
                  {selectedPlayer ? (
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl sticky top-24">
                      {/* Photo Header */}
                      {selectedPlayer.carPhoto ? (
                        <div className="h-44 w-full relative">
                          <img 
                            src={selectedPlayer.carPhoto} 
                            alt="Racer car" 
                            className="w-full h-full object-cover" 
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-transparent to-transparent"></div>
                        </div>
                      ) : (
                        <div className="h-36 bg-gradient-to-tr from-slate-950 to-slate-900 flex flex-col items-center justify-center text-slate-700 border-b border-slate-800">
                          <Car className="w-12 h-12" />
                          <span className="text-[10px] text-slate-500 font-bold uppercase mt-2">No car photo uploaded</span>
                        </div>
                      )}

                      {/* Body Info */}
                      <div className="p-6 space-y-4">
                        <div className="flex justify-between items-start">
                          <div>
                            <h4 className="text-xl font-black text-white uppercase tracking-wider">
                              {selectedPlayer.gamertag}
                            </h4>
                            <p className="text-xs text-slate-400 mt-0.5 italic">
                              "{selectedPlayer.motto}"
                            </p>
                          </div>
                          <div className="text-right">
                            <span className="text-xs font-bold text-slate-500 block uppercase">PTS</span>
                            <span className="text-2xl font-black text-rose-500">{selectedPlayer.score || 0}</span>
                          </div>
                        </div>

                        <div className="border-t border-slate-800/80 pt-4 space-y-3">
                          <div>
                            <span className="text-[10px] font-bold text-rose-400 uppercase tracking-widest block mb-1">
                              Driver Biography
                            </span>
                            <p className="text-xs text-slate-300 leading-relaxed bg-slate-950 p-3 rounded-lg border border-slate-800/50">
                              {selectedPlayer.aboutMe || "This driver keeps their cards close. No about me bio provided."}
                            </p>
                          </div>

                          {selectedPlayer.id === currentDriverId && (
                            <button
                              onClick={openEditProfileModal}
                              className="w-full bg-slate-800 hover:bg-slate-750 border border-slate-700 hover:text-white text-slate-200 text-xs font-bold uppercase py-2 rounded-lg transition"
                            >
                              Modify My Driver Card
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-slate-900/40 border border-dashed border-slate-800 rounded-2xl p-8 text-center text-slate-500 sticky top-24">
                      <User className="w-12 h-12 text-slate-800 mx-auto mb-3" />
                      <p className="text-sm font-medium">Select any competitor on the leaderboard to view their full racing garage, motto, and custom car picture.</p>
                    </div>
                  )}
                </div>

              </div>
            )}

            {/* TAB 2: PIT LANE LIVE CHAT */}
            {activeTab === 'pit-lane' && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl flex flex-col h-[600px] max-w-4xl mx-auto">
                <div className="p-4 border-b border-slate-800 bg-gradient-to-r from-slate-900 to-slate-900/40 flex items-center justify-between">
                  <div>
                    <h3 className="font-extrabold text-base uppercase tracking-wider text-slate-200 flex items-center gap-2">
                      <MessageSquare className="w-5 h-5 text-rose-500" />
                      Pit Lane Live Chat
                    </h3>
                    <p className="text-xs text-slate-400">Discuss setups, schedules, and post-race telemetry with other competitors.</p>
                  </div>
                </div>

                {/* Messages Box */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-950/40">
                  {chatMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-500 text-sm">
                      <MessageSquare className="w-12 h-12 text-slate-800 mb-3" />
                      No transmission received in Pit Lane yet. Be the first to type!
                    </div>
                  ) : (
                    chatMessages.map((msg) => {
                      const isMe = msg.driverId === currentDriverId;
                      const isAdminMsg = msg.role === 'admin';
                      return (
                        <div key={msg.id} className={`flex items-start gap-3 max-w-[85%] ${isMe ? 'ml-auto flex-row-reverse' : ''}`}>
                          {/* Sender Profile Pic */}
                          {msg.carPhoto ? (
                            <img 
                              src={msg.carPhoto} 
                              alt="Sender's car build" 
                              className="w-9 h-9 rounded-lg object-cover border border-slate-800 shrink-0" 
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                              <Car className="w-5 h-5" />
                            </div>
                          )}

                          {/* Message Body */}
                          <div className="space-y-1">
                            <div className={`flex items-center gap-1.5 text-xs ${isMe ? 'justify-end' : ''}`}>
                              <span className={`font-black tracking-wide ${isMe ? 'text-rose-400' : 'text-slate-300'}`}>
                                @{msg.gamertag}
                              </span>
                              {isAdminMsg && (
                                <span className="bg-rose-500/20 text-rose-400 border border-rose-500/30 text-[9px] px-1.5 py-0.5 rounded font-black uppercase">
                                  Crew Chief
                                </span>
                              )}
                              <span className="text-[10px] text-slate-600">
                                {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                              {isAdmin && (
                                <button 
                                  onClick={() => handleDeleteChatMessage(msg.id)}
                                  className="text-slate-600 hover:text-rose-500 transition p-0.5" 
                                  title="Delete Message"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                            <div className={`text-sm px-3.5 py-2.5 rounded-2xl leading-relaxed break-all ${
                              isMe 
                                ? 'bg-rose-600 text-white rounded-tr-none' 
                                : isAdminMsg
                                  ? 'bg-rose-950/40 border border-rose-900/50 text-rose-100 rounded-tl-none'
                                  : 'bg-slate-800 text-slate-100 rounded-tl-none border border-slate-700/40'
                            }`}>
                              {msg.message}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={chatBottomRef} />
                </div>

                {/* Input Bar */}
                <div className="p-4 border-t border-slate-800 bg-slate-900">
                  <form onSubmit={handleSendChatMessage} className="flex gap-2">
                    <input 
                      type="text"
                      maxLength={300}
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder={myDriverProfile ? "Type a transmission to the paddock..." : "Please log in to a Gamertag account to chat."}
                      disabled={!myDriverProfile || sendingMessage}
                      className="flex-1 bg-slate-950 border border-slate-800 focus:border-rose-500 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-700 outline-none transition disabled:opacity-50"
                    />
                    <button 
                      type="submit"
                      disabled={!myDriverProfile || !chatInput.trim() || sendingMessage}
                      className="bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white p-2.5 rounded-xl transition flex items-center justify-center shrink-0"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* TAB 3: CHAMPIONSHIP NEWS */}
            {activeTab === 'news' && (
              <div className="space-y-8 max-w-4xl mx-auto">
                {/* ADMIN NEWS CREATOR PANEL */}
                {isAdmin && (
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
                    <div className="flex items-center gap-2 mb-1">
                      <Newspaper className="w-5 h-5 text-emerald-400" />
                      <h3 className="font-extrabold text-base uppercase tracking-wider text-slate-200">
                        Admin Paddock Bulletin Creator
                      </h3>
                    </div>
                    <p className="text-xs text-slate-400">Post announcements, race schedule edits, penalties, or custom media bulletins to all registered drivers.</p>
                    
                    <form onSubmit={handlePublishNews} className="space-y-4 pt-2">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Article Title *</label>
                          <input 
                            type="text"
                            required
                            placeholder="e.g. Schedule Change: Nürburgring GP Postponed"
                            value={newsTitle}
                            onChange={(e) => setNewsTitle(e.target.value)}
                            className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-lg px-3.5 py-2 text-xs text-white outline-none transition"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Banner Image (Optional)</label>
                          <div className="flex items-center gap-3 bg-slate-950 p-2 rounded-lg border border-slate-800">
                            <input 
                              type="file" 
                              accept="image/*" 
                              id="news-image-upload" 
                              className="hidden" 
                              onChange={(e) => handleCarPhotoUpload(e, 'news')}
                            />
                            <label 
                              htmlFor="news-image-upload"
                              className="cursor-pointer bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold uppercase px-3 py-1.5 rounded transition"
                            >
                              Upload Image
                            </label>
                            {newsImage ? (
                              <span className="text-[10px] text-emerald-400 font-bold truncate max-w-[120px]">Image Loaded ✓</span>
                            ) : (
                              <span className="text-[10px] text-slate-600">No media attached</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Content Text *</label>
                        <textarea 
                          rows={4}
                          required
                          placeholder="Type your official announcement here..."
                          value={newsContent}
                          onChange={(e) => setNewsContent(e.target.value)}
                          className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-lg px-3.5 py-2 text-xs text-white outline-none transition resize-none"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={publishingNews || !newsTitle.trim() || !newsContent.trim()}
                        className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-extrabold uppercase text-xs py-2.5 px-6 rounded-lg transition"
                      >
                        {publishingNews ? 'Publishing...' : 'Publish Bulletin'}
                      </button>
                    </form>
                  </div>
                )}

                {/* LIVE NEWS FEED */}
                <div className="space-y-6">
                  <h3 className="font-extrabold text-lg uppercase tracking-wider text-slate-200 flex items-center gap-2">
                    <Newspaper className="w-5 h-5 text-emerald-400" />
                    Championship Bulletin Feed
                  </h3>

                  {newsArticles.length === 0 ? (
                    <div className="bg-slate-900/40 border border-dashed border-slate-800 rounded-2xl p-16 text-center text-slate-500">
                      <Newspaper className="w-12 h-12 text-slate-800 mx-auto mb-3" />
                      <h4 className="font-bold text-white text-sm mb-1 font-sans">Paddock Wire is Quiet</h4>
                      <p className="text-xs max-w-sm mx-auto leading-relaxed">No official announcements have been dispatched from race direction yet.</p>
                    </div>
                  ) : (
                    newsArticles.map((article) => (
                      <div key={article.id} className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-lg flex flex-col md:flex-row">
                        {article.image && (
                          <div className="md:w-1/3 relative h-48 md:h-auto min-h-[160px]">
                            <img 
                              src={article.image} 
                              alt="Article visual banner" 
                              className="w-full h-full object-cover" 
                            />
                          </div>
                        )}
                        <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-black text-rose-500 uppercase tracking-widest flex items-center gap-1.5">
                                <Calendar className="w-3.5 h-3.5" />
                                {new Date(article.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                              </span>
                              {isAdmin && (
                                <button 
                                  onClick={() => handleDeleteNews(article.id)}
                                  className="text-slate-500 hover:text-rose-500 transition p-1" 
                                  title="Delete Article"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                            <h4 className="text-lg font-black text-white uppercase tracking-wider">{article.title}</h4>
                            <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">{article.content}</p>
                          </div>
                          <div className="border-t border-slate-800 pt-3 text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                            Issued by Race Direction • Official OGS Transmission
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </>
        )}

      </main>

      {/* FOOTER */}
      <footer className="border-t border-slate-900 bg-slate-950/80 py-6 text-center text-xs text-slate-600 mt-12">
        <div className="max-w-7xl mx-auto px-4">
          <p>© {new Date().getFullYear()} OGS FORZA 6 CHAMPIONSHIP SERIES • DESIGNED FOR SPEED</p>
        </div>
      </footer>

      {/* ADMIN LOG-IN PIN MODAL */}
      {showAdminModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-sm shadow-2xl">
            <h3 className="text-lg font-black text-white uppercase tracking-wider mb-2">
              Crew Chief Override
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Enter the admin password to unlock score adjustments and article publication tools.
            </p>

            <form onSubmit={handleVerifyAdmin} className="space-y-4">
              <div>
                <input 
                  type="password"
                  placeholder="Enter access code"
                  required
                  value={adminPin}
                  onChange={(e) => setAdminPin(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-rose-500 rounded-lg px-4 py-2.5 text-sm text-white placeholder-slate-700 outline-none transition"
                />
              </div>

              {adminError && (
                <div className="text-xs text-rose-500 font-bold">
                  {adminError}
                </div>
              )}

              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => { setShowAdminModal(false); setAdminPin(''); setAdminError(''); }}
                  className="bg-slate-800 hover:bg-slate-750 text-slate-300 text-xs font-bold uppercase px-4 py-2 rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold uppercase px-4 py-2 rounded-lg transition"
                >
                  Confirm Access
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODIFY PROFILE EDIT MODAL */}
      {isEditProfileOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl w-full max-w-lg shadow-2xl space-y-4">
            <h3 className="text-lg font-black text-white uppercase tracking-wider">
              Edit Driver Profile
            </h3>

            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Driver Motto
                </label>
                <input 
                  type="text" 
                  value={editMotto}
                  onChange={(e) => setEditMotto(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-rose-500 rounded-lg px-3.5 py-2 text-xs text-white outline-none transition"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  About Me / Racing Bio
                </label>
                <textarea 
                  rows={3}
                  value={editAbout}
                  onChange={(e) => setEditAbout(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-rose-500 rounded-lg px-3.5 py-2 text-xs text-white outline-none transition resize-none"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Update Car Photo
                </label>
                <div className="flex items-center gap-4 bg-slate-950 p-4 rounded-xl border border-slate-800/80">
                  <div className="relative flex items-center justify-center w-20 h-14 bg-slate-900 border border-slate-800 rounded-lg overflow-hidden shrink-0">
                    {editCarPhoto ? (
                      <img src={editCarPhoto} alt="Car edit" className="w-full h-full object-cover" />
                    ) : (
                      <Car className="w-6 h-6 text-slate-700" />
                    )}
                  </div>
                  <div className="flex-1">
                    <input 
                      type="file" 
                      accept="image/*" 
                      id="car-upload-edit" 
                      className="hidden" 
                      onChange={(e) => handleCarPhotoUpload(e, 'edit')}
                    />
                    <label 
                      htmlFor="car-upload-edit"
                      className="inline-flex items-center gap-2 cursor-pointer bg-slate-800 hover:bg-slate-750 text-slate-200 text-xs font-bold uppercase px-3 py-1.5 rounded-lg transition"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload New
                    </label>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex gap-2 justify-end pt-2">
              <button
                type="button"
                onClick={() => setIsEditProfileOpen(false)}
                className="bg-slate-800 hover:bg-slate-750 text-slate-300 text-xs font-bold uppercase px-4 py-2 rounded-lg transition"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveProfileUpdates}
                disabled={savingProfile}
                className="bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold uppercase px-4 py-2 rounded-lg transition disabled:opacity-50"
              >
                {savingProfile ? 'Saving...' : 'Save Profile Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}