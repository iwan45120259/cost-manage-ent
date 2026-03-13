import { collection, getDocs, deleteDoc, doc } from 'firebase/firestore';
import { db } from '@/lib/firebase';

/**
 * Identifies and deletes transactions that are not linked to any valid project.
 * A transaction is considered an "orphan" if:
 * 1. Its projectId is missing or empty.
 * 2. Its projectId does not exist in the projects collection.
 */
export async function clearOrphanTransactions() {
    try {
        console.log('🔍 Checking for orphan transactions...');

        // 1. Get all projects to create a set of valid IDs
        const projectsRef = collection(db, 'projects');
        const projectsSnapshot = await getDocs(projectsRef);
        const validProjectIds = new Set(projectsSnapshot.docs.map(d => d.id));

        // 2. Get all transactions
        const transactionsRef = collection(db, 'transactions');
        const transactionsSnapshot = await getDocs(transactionsRef);

        console.log(`📝 Total transactions found: ${transactionsSnapshot.size}`);

        let deleted = 0;
        const errors: string[] = [];

        // 3. Find and delete orphans
        for (const transDoc of transactionsSnapshot.docs) {
            const data = transDoc.data();
            const projectId = data.projectId;

            const isOrphan = !projectId || !validProjectIds.has(projectId);

            if (isOrphan) {
                try {
                    await deleteDoc(doc(db, 'transactions', transDoc.id));
                    console.log(`  ✓ Deleted orphan transaction: ${transDoc.id} (Project Reference: ${projectId || 'None'})`);
                    deleted++;
                } catch (err: any) {
                    const errorMsg = `Failed to delete ${transDoc.id}: ${err.message}`;
                    console.error(`  ✗ ${errorMsg}`);
                    errors.push(errorMsg);
                }
            }
        }

        console.log(`\n✅ Successfully cleaned up ${deleted} orphan transactions!`);
        return { deleted, errors };
    } catch (error: any) {
        console.error('❌ Error during cleanup:', error);
        throw error;
    }
}
