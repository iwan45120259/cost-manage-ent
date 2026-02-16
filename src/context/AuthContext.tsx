"use client";
import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import { auth } from "../lib/firebase";
import { getUserRole, createUserProfile } from "@/lib/firestore";

interface AuthContextType {
    user: User | null;
    role: string | null;
    loading: boolean;
    loginWithDev?: (role: string) => void;
    logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({ user: null, role: null, loading: true, logout: async () => { } });

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
    const [user, setUser] = useState<User | null>(null);
    const [role, setRole] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        console.log("AuthContext: Listener mounting...");
        const unsubscribe = onAuthStateChanged(auth, async (user) => {
            console.log("AuthContext: Auth State Changed:", user ? user.email : "No User");
            if (user) {
                setUser(user);
                // Create profile if not exists, and get role
                try {
                    // Note: In real app, might want to check if profile exists first to avoid write on every reload if logic changes
                    const userRole = await createUserProfile(user.uid, user.email || "", user.displayName || "");
                    setRole(userRole);
                } catch (error) {
                    console.error("Error setting up user profile:", error);
                    setRole(null);
                }
            } else {
                setUser(null);
                setRole(null);
            }
            setLoading(false);
        });

        return () => unsubscribe();
    }, []);

    return (
        <AuthContext.Provider value={{
            user,
            role,
            loading,
            loginWithDev: (devRole: string) => {
                const mockUser = {
                    uid: 'dev-user-' + Date.now(),
                    email: 'dev@test.com',
                    displayName: 'Dev Tester',
                    emailVerified: true,
                    isAnonymous: false,
                    metadata: {},
                    providerData: [],
                    refreshToken: '',
                    tenantId: null,
                    delete: async () => { },
                    getIdToken: async () => '',
                    getIdTokenResult: async () => ({
                        token: '',
                        signInProvider: 'password',
                        claims: {},
                        authTime: '',
                        issuedAtTime: '',
                        expirationTime: ''
                    }),
                    reload: async () => { },
                    toJSON: () => ({}),
                    phoneNumber: null,
                    photoURL: null,
                    providerId: 'firebase'
                } as unknown as User;
                setUser(mockUser);
                setRole(devRole);
                setLoading(false);
            },
            logout: async () => {
                try {
                    await auth.signOut();
                } catch (error) {
                    console.error("Firebase signOut error", error);
                }
                // Always clear local state, even if Firebase was already signed out (for Dev mode)
                setUser(null);
                setRole(null);
            }
        }}>
            {!loading ? children : <div className="flex h-screen items-center justify-center">กำลังโหลด...</div>}
        </AuthContext.Provider>
    );
};
