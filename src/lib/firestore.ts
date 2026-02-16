import {
    collection,
    doc,
    getDoc,
    setDoc,
    addDoc,
    updateDoc,
    deleteDoc,
    query,
    where,
    getDocs,
    orderBy,
    serverTimestamp,
    Timestamp
} from "firebase/firestore";
import { db } from "./firebase";
import { generateNextProjectCode } from "./generate_project_code";

// --- User & Role Management ---

export const getUserRole = async (uid: string): Promise<string | null> => {
    try {
        const userDoc = await getDoc(doc(db, "users", uid));
        if (userDoc.exists()) {
            return userDoc.data().role;
        }
        return null;
    } catch (error) {
        console.error("Error fetching user role:", error);
        return null;
    }
};

export const createUserProfile = async (uid: string, email: string, displayName: string) => {
    try {
        const userRef = doc(db, "users", uid);
        const userDoc = await getDoc(userRef);

        if (!userDoc.exists()) {
            // Default new users to 'pending' unless specific email or domain
            let role = 'pending';
            if (email === 'nateetorn@gmail.com') {
                role = 'super_admin';
            } else if (email.endsWith('@som-krob-kid.com')) {
                role = 'user'; // Auto-approve company domain
            }

            await setDoc(userRef, {
                email,
                displayName,
                role,
                createdAt: serverTimestamp()
            });
            return role;
        }
        return userDoc.data()?.role;
    } catch (error) {
        console.error("Error creating user profile:", error);
        return null;
    }
};

export const deleteUserProfile = async (uid: string) => {
    await deleteDoc(doc(db, "users", uid));
};

export const getAllUsers = async () => {
    const q = query(collection(db, "users"), orderBy("createdAt", "desc"));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() }));
};

export const getUser = async (uid: string) => {
    const docRef = doc(db, "users", uid);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
        const data = docSnap.data();
        return {
            uid: docSnap.id,
            displayName: data.displayName,
            email: data.email,
            role: data.role
        };
    }
    return null;
};

export const updateUserRole = async (uid: string, newRole: string) => {
    const userRef = doc(db, "users", uid);
    await updateDoc(userRef, { role: newRole });
};

// --- Projects ---
// Interfaces defined here or in a separate types file would be better, but for speed keeping in JS/TS mixed style for now.

export const createProject = async (projectData: any, userData: { uid: string, displayName: string | null, email: string | null }) => {
    try {
        // Generate project code if not provided
        const projectCode = projectData.projectCode || await generateNextProjectCode();

        const docRef = await addDoc(collection(db, "projects"), {
            ...projectData,
            projectCode,
            createdBy: userData.uid,
            ownerName: userData.displayName || "Unknown",
            ownerEmail: userData.email || "Unknown",
            createdAt: serverTimestamp(),
            status: "draft"
        });
        return docRef.id;
    } catch (error) {
        console.error("Error creating project:", error);
        throw error;
    }
};

export const getProjects = async () => {
    // In a real app, might want to filter by user or show all depending on role
    // For Finance, show all. For Owner, maybe only theirs? 
    // Requirement says: Finance view all. Owner view/edit. 
    // We will fetch all for now and filter in UI or refinement.
    const q = query(collection(db, "projects"), orderBy("createdAt", "desc"));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
};

export const getProjectById = async (id: string) => {
    const docRef = doc(db, "projects", id);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
        return { id: docSnap.id, ...docSnap.data() };
    } else {
        return null;
    }
};

export const updateProject = async (id: string, data: any) => {
    const docRef = doc(db, "projects", id);
    await updateDoc(docRef, { ...data, updatedAt: serverTimestamp() });
};

/**
 * Delete project with validation and cascade delete
 * Returns: { success: boolean, message: string, pendingPayouts?: number, completedPayouts?: number }
 */
export const deleteProjectWithValidation = async (id: string): Promise<{
    success: boolean;
    message: string;
    pendingPayouts?: number;
    completedPayouts?: number;
}> => {
    try {
        // 1. Check for payouts
        const payoutsQuery = query(collection(db, "payouts"), where("projectId", "==", id));
        const payoutsSnapshot = await getDocs(payoutsQuery);

        const pendingPayouts = payoutsSnapshot.docs.filter(doc => doc.data().status === "pending");
        const completedPayouts = payoutsSnapshot.docs.filter(doc => doc.data().status === "completed");

        // 2. Prevent deletion if there are pending payouts
        if (pendingPayouts.length > 0) {
            return {
                success: false,
                message: `ไม่สามารถลบโปรเจกต์ได้ เนื่องจากมีรายการจ่ายเงินที่รอดำเนินการ ${pendingPayouts.length} รายการ\nกรุณาจ่ายเงินหรือยกเลิกรายการเหล่านี้ก่อน`,
                pendingPayouts: pendingPayouts.length,
                completedPayouts: completedPayouts.length
            };
        }

        return {
            success: true,
            message: "สามารถลบได้",
            pendingPayouts: 0,
            completedPayouts: completedPayouts.length
        };
    } catch (error: any) {
        return {
            success: false,
            message: `เกิดข้อผิดพลาด: ${error.message}`
        };
    }
};

/**
 * Delete project and all related data (transactions and payouts)
 * Should only be called after validation
 */
export const deleteProjectCascade = async (id: string): Promise<void> => {
    // 1. Delete all transactions
    const transactionsQuery = query(collection(db, "transactions"), where("projectId", "==", id));
    const transactionsSnapshot = await getDocs(transactionsQuery);
    const transactionDeletePromises = transactionsSnapshot.docs.map(doc =>
        deleteDoc(doc.ref)
    );
    await Promise.all(transactionDeletePromises);

    // 2. Delete all payouts
    const payoutsQuery = query(collection(db, "payouts"), where("projectId", "==", id));
    const payoutsSnapshot = await getDocs(payoutsQuery);
    const payoutDeletePromises = payoutsSnapshot.docs.map(doc =>
        deleteDoc(doc.ref)
    );
    await Promise.all(payoutDeletePromises);

    // 3. Delete the project
    await deleteDoc(doc(db, "projects", id));
};

// Keep old function for backward compatibility (but use new one)
export const deleteProject = async (id: string) => {
    await deleteProjectCascade(id);
};

export interface ProjectFinancials {
    totalRevenue: number;
    totalCost: number;
    netProfit: number;
    margin: number;
    updatedAt: any;
}

export const updateProjectFinancials = async (projectId: string, financials: Omit<ProjectFinancials, 'updatedAt'>) => {
    const docRef = doc(db, "projects", projectId);
    await updateDoc(docRef, {
        financials: {
            ...financials,
            updatedAt: serverTimestamp()
        }
    });
};

// --- Transactions ---

export const addTransaction = async (projectId: string, transactionData: any) => {
    return await addDoc(collection(db, "transactions"), {
        ...transactionData,
        projectId,
        createdAt: serverTimestamp()
    });
};

export const getTransactionsByProject = async (projectId: string) => {
    // Removed orderBy to avoid needing a composite index for now
    const q = query(collection(db, "transactions"), where("projectId", "==", projectId));
    const querySnapshot = await getDocs(q);
    const results = querySnapshot.docs.map(doc => {
        const data = doc.data();
        // Normalize data to handle legacy fields
        return {
            id: doc.id,
            ...data,
            name: data.name || data.description || "Unknown",
            cost: data.cost !== undefined ? Number(data.cost) : (data.capitalCost !== undefined ? Number(data.capitalCost) : 0),
            sellingPrice: Number(data.sellingPrice || 0),
            margin: Number(data.margin || 0),
            type: data.type || data.expenseType || 'supplier',
            payer: data.payer || data.payeeName || null,
            createdAt: data.createdAt, // Ensure createdAt is passed through

            // Tax Settings Defaults
            includeVat: data.includeVat !== undefined ? data.includeVat : true, // Default to true (Standard)
            includeWht: data.includeWht !== undefined ? data.includeWht : true, // Default to true (Standard)

            // Expense WHT
            expenseWhtRate: Number(data.expenseWhtRate || 0),
            isAbsorb: data.isAbsorb !== undefined ? data.isAbsorb : false,
            costIncludeVat: data.costIncludeVat !== undefined ? data.costIncludeVat : false
        };
    });

    // Sort client-side (Newest first)
    return results.sort((a: any, b: any) => {
        const timeA = a.createdAt?.seconds || 0;
        const timeB = b.createdAt?.seconds || 0;
        return timeB - timeA;
    });
};

export const getAllTransactions = async () => {
    const q = query(collection(db, "transactions"), orderBy("createdAt", "desc"));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => {
        const data = doc.data();
        return {
            id: doc.id,
            ...data,
            name: data.name || data.description || "Unknown",
            cost: data.cost !== undefined ? Number(data.cost) : (data.capitalCost !== undefined ? Number(data.capitalCost) : 0),
            sellingPrice: Number(data.sellingPrice || 0),
            margin: Number(data.margin || 0),
            type: data.type || data.expenseType || 'supplier',
            payer: data.payer || data.payeeName || null,
            createdAt: data.createdAt,
            includeVat: data.includeVat !== undefined ? data.includeVat : true,
            includeWht: data.includeWht !== undefined ? data.includeWht : true,
            expenseWhtRate: Number(data.expenseWhtRate || 0),
            isAbsorb: data.isAbsorb !== undefined ? data.isAbsorb : false,
            costIncludeVat: data.costIncludeVat !== undefined ? data.costIncludeVat : false
        };
    });
};

// --- Payouts ---

export const createPayouts = async (projectId: string, projectName: string, payouts: any[]) => {
    // For simplicity loop now
    for (const payout of payouts) {
        await addDoc(collection(db, "payouts"), {
            ...payout,
            projectId,
            projectName,
            status: "pending",
            createdAt: serverTimestamp()
        });
    }
};

// For backup import - preserve original status
export const createPayoutsPreserveStatus = async (projectId: string, projectName: string, payouts: any[]) => {
    for (const payout of payouts) {
        await addDoc(collection(db, "payouts"), {
            ...payout,
            projectId,
            projectName,
            // Keep original status if it exists, otherwise default to pending
            status: payout.status || "pending",
            createdAt: serverTimestamp()
        });
    }
};

export const getPendingPayouts = async () => {
    const q = query(collection(db, "payouts"), where("status", "==", "pending"));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
};

export const getPayoutsByProject = async (projectId: string) => {
    const q = query(collection(db, "payouts"), where("projectId", "==", projectId));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
};

export const updatePayoutStatus = async (payoutId: string, status: string, slipUrl: string | null = null) => {
    const docRef = doc(db, "payouts", payoutId);
    const updateData: any = { status };
    if (slipUrl) updateData.slipUrl = slipUrl;
    if (status === 'completed') updateData.paidAt = serverTimestamp();

    await updateDoc(docRef, updateData);
};

export const checkAndCompleteProject = async (projectId: string) => {
    // Check if there are any PENDING payouts for this project
    const q = query(
        collection(db, "payouts"),
        where("projectId", "==", projectId),
        where("status", "==", "pending")
    );
    const snapshot = await getDocs(q);

    // If no pending payouts, mark project as completed
    if (snapshot.empty) {
        await updateDoc(doc(db, "projects", projectId), {
            status: "completed",
            completedAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        });
    }
};

export const deleteTransaction = async (id: string) => {
    await deleteDoc(doc(db, "transactions", id));
};

export const updateTransaction = async (id: string, data: any) => {
    await updateDoc(doc(db, "transactions", id), data);
};

export const updateProjectStatus = async (projectId: string, status: string) => {
    const data: any = { status, updatedAt: serverTimestamp() };
    if (status === 'completed') {
        data.completedAt = serverTimestamp();
    }
    await updateDoc(doc(db, "projects", projectId), data);
};

// --- CSV Import Functions ---

export interface ImportProjectData {
    projectName: string;
    ownerEmail: string;
    ownerName?: string;
    status: 'draft' | 'pending' | 'completed';
    transactions: ImportTransactionData[];
}

export interface ImportTransactionData {
    date: string;
    description: string;
    category: string;
    // amount: number; // Deprecated
    cost: number;
    sellingPrice: number;
    expenseType: 'goods' | 'services';
    payeeName?: string;
    payeePercentage?: number;
    payer?: string;
}

export interface ImportResult {
    success: boolean;
    projectsCreated: number;
    transactionsCreated: number;
    errors: string[];
}

// Get user by email
export async function getUserByEmail(email: string): Promise<{ uid: string; email: string; displayName: string } | null> {
    try {
        const usersRef = collection(db, "users");
        const q = query(usersRef, where("email", "==", email));
        const snapshot = await getDocs(q);

        if (snapshot.empty) {
            return null;
        }

        const userDoc = snapshot.docs[0];
        return {
            uid: userDoc.id,
            email: userDoc.data().email,
            displayName: userDoc.data().displayName
        };
    } catch (error) {
        console.error("Error getting user by email:", error);
        return null;
    }
}

// Import projects with transactions
export async function importProjects(projects: ImportProjectData[]): Promise<ImportResult> {
    const result: ImportResult = {
        success: true,
        projectsCreated: 0,
        transactionsCreated: 0,
        errors: []
    };

    try {
        for (const projectData of projects) {
            try {
                // Check if owner exists
                const owner = await getUserByEmail(projectData.ownerEmail);
                if (!owner) {
                    result.errors.push(`Owner not found: ${projectData.ownerEmail} for project "${projectData.projectName}"`);
                    continue;
                }

                // Create project
                const projectRef = await addDoc(collection(db, "projects"), {
                    projectName: projectData.projectName,
                    createdBy: owner.uid,
                    ownerEmail: owner.email,
                    ownerName: projectData.ownerName || owner.displayName,
                    status: projectData.status,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                });

                result.projectsCreated++;

                // Create transactions
                for (const transaction of projectData.transactions) {
                    await addDoc(collection(db, "transactions"), {
                        projectId: projectRef.id,
                        date: transaction.date,
                        description: transaction.description,
                        category: transaction.category,
                        // amount: transaction.amount, // Removed
                        cost: transaction.cost,
                        sellingPrice: transaction.sellingPrice,
                        margin: transaction.sellingPrice - transaction.cost,
                        expenseType: transaction.expenseType,
                        payeeName: transaction.payeeName || null,
                        payer: transaction.payer || transaction.payeeName || null, // Map payer
                        payeePercentage: transaction.payeePercentage || null,
                        // Default flags
                        includeVat: true,
                        includeWht: true,
                        costIncludeVat: false,
                        expenseWhtRate: 0,
                        isAbsorb: false,
                        createdAt: serverTimestamp(),
                        updatedAt: serverTimestamp()
                    });

                    result.transactionsCreated++;
                }

                // If project has services transactions, generate payouts
                const hasServices = projectData.transactions.some(t => t.expenseType === 'services');
                if (hasServices && (projectData.status === 'pending' || projectData.status === 'completed')) {
                    // Calculate and create payouts
                    const payeeMap = new Map<string, number>();

                    projectData.transactions.forEach(t => {
                        if (t.expenseType === 'services' && t.payeeName && t.payeePercentage) {
                            const payoutAmount = (t.cost * (t.payeePercentage || 0)) / 100;
                            const current = payeeMap.get(t.payeeName) || 0;
                            payeeMap.set(t.payeeName, current + payoutAmount);
                        }
                    });

                    // Create payout records
                    for (const [payeeName, totalAmount] of payeeMap.entries()) {
                        await addDoc(collection(db, "payouts"), {
                            projectId: projectRef.id,
                            projectName: projectData.projectName,
                            payeeName,
                            totalAmount,
                            status: 'pending',
                            createdAt: serverTimestamp()
                        });
                    }
                }

            } catch (error: any) {
                result.errors.push(`Error importing project "${projectData.projectName}": ${error.message}`);
                result.success = false;
            }
        }

    } catch (error: any) {
        result.errors.push(`Import failed: ${error.message}`);
        result.success = false;
    }

    return result;
}

// --- Settings ---

export interface SystemSettings {
    geminiApiKey?: string;
    geminiModel?: string; // e.g. "gemini-1.5-flash"
    updatedAt?: any;
    updatedBy?: string;
}

export async function getSystemSettings(): Promise<SystemSettings> {
    try {
        const docRef = doc(db, "settings", "general");
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
            return docSnap.data() as SystemSettings;
        }
        return {};
    } catch (error) {
        console.error("Error fetching system settings:", error);
        return {};
    }
}

export async function updateSystemSettings(settings: SystemSettings, userId: string) {
    try {
        const docRef = doc(db, "settings", "general");
        await setDoc(docRef, {
            ...settings,
            updatedAt: serverTimestamp(),
            updatedBy: userId
        }, { merge: true });
    } catch (error) {
        console.error("Error updating system settings:", error);
        throw error;
    }
}
