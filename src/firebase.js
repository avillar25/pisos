import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyCvlaZoLWQw0jrbjtPooS14edrpbGlkkN4",
  authDomain: "pisos-41c98.firebaseapp.com",
  projectId: "pisos-41c98",
  storageBucket: "pisos-41c98.firebasestorage.app",
  messagingSenderId: "108283323048",
  appId: "1:108283323048:web:8adc188cb78c279379589d"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
