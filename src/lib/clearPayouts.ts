/**
 * Script to delete pending payouts with "Unknown" or "test" project names
 * Run in browser console on the Finance page
 */

import { collection, query, where, getDocs, deleteDoc, doc } from 'firebase/firestore';
import { db } from '@/lib/firebase';

export async function clearUnknownPayouts() {
    try {
        console.log('🔍 Searching for payouts to delete...');

        // Get all pending payouts
        const payoutsRef = collection(db, 'payouts');
        const q = query(payoutsRef, where('status', '==', 'pending'));
        const snapshot = await getDocs(q);

        if (snapshot.empty) {
            console.log('✅ No pending payouts found.');
            return { deleted: 0, errors: [] };
        }

        console.log(`📝 Found ${snapshot.size} pending payouts`);

        let deleted = 0;
        const errors: string[] = [];

        // Filter and delete payouts with "Unknown" or "test" project names
        for (const docSnapshot of snapshot.docs) {
            const payout = docSnapshot.data();
            const projectName = payout.projectName || '';

            // Check if project name is "Unknown" or "test" (case insensitive)
            if (projectName.toLowerCase() === 'unknown' || projectName.toLowerCase() === 'test') {
                try {
                    await deleteDoc(doc(db, 'payouts', docSnapshot.id));
                    console.log(`  ✓ Deleted payout for: ${payout.payeeName} (${projectName})`);
                    deleted++;
                } catch (err: any) {
                    const errorMsg = `Failed to delete payout ${docSnapshot.id}: ${err.message}`;
                    console.error(`  ✗ ${errorMsg}`);
                    errors.push(errorMsg);
                }
            }
        }

        console.log(`\n✅ Successfully deleted ${deleted} payouts!`);
        if (errors.length > 0) {
            console.error(`❌ ${errors.length} errors occurred:`);
            errors.forEach(err => console.error(`  - ${err}`));
        }

        return { deleted, errors };
    } catch (error: any) {
        console.error('❌ Error:', error);
        throw error;
    }
}

// To use this script:
// 1. Import this function in your component
// 2. Call clearUnknownPayouts()
// 3. Or add a button in the Finance page to trigger this function
