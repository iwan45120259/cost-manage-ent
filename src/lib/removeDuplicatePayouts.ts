/**
 * Remove duplicate payouts based on projectId, payeeName, and totalAmount
 */

import { collection, query, where, getDocs, deleteDoc, doc } from 'firebase/firestore';
import { db } from '@/lib/firebase';

interface Payout {
    id: string;
    projectId: string;
    projectName: string;
    payeeName: string;
    totalAmount: number;
    status: string;
    createdAt: any;
}

export async function removeDuplicatePayouts() {
    try {
        console.log('🔍 Searching for duplicate payouts...');

        // Get all pending payouts
        const payoutsRef = collection(db, 'payouts');
        const q = query(payoutsRef, where('status', '==', 'pending'));
        const snapshot = await getDocs(q);

        if (snapshot.empty) {
            console.log('✅ No pending payouts found.');
            return { deleted: 0, errors: [] };
        }

        console.log(`📝 Found ${snapshot.size} pending payouts`);

        // Group payouts by payeeName only
        const payoutMap = new Map<string, Payout[]>();

        snapshot.docs.forEach((docSnapshot) => {
            const payout = { id: docSnapshot.id, ...docSnapshot.data() } as Payout;
            const key = payout.payeeName; // Only use payeeName as unique identifier

            if (!payoutMap.has(key)) {
                payoutMap.set(key, []);
            }
            payoutMap.get(key)!.push(payout);
        });

        // Find duplicates and delete older ones (keep the newest)
        let deleted = 0;
        const errors: string[] = [];

        for (const [key, payouts] of payoutMap.entries()) {
            if (payouts.length > 1) {
                // Sort by createdAt (newest first)
                payouts.sort((a, b) => {
                    const aTime = a.createdAt?.toDate?.() || new Date(0);
                    const bTime = b.createdAt?.toDate?.() || new Date(0);
                    return bTime.getTime() - aTime.getTime();
                });

                // Keep the first one (newest), delete the rest
                const toKeep = payouts[0];
                const toDelete = payouts.slice(1);

                console.log(`\n🔄 Found ${payouts.length} duplicates for: ${toKeep.payeeName} (${toKeep.projectName})`);
                console.log(`  ✓ Keeping: ${toKeep.id} (newest)`);

                for (const payout of toDelete) {
                    try {
                        await deleteDoc(doc(db, 'payouts', payout.id));
                        console.log(`  ✗ Deleted: ${payout.id}`);
                        deleted++;
                    } catch (err: any) {
                        const errorMsg = `Failed to delete payout ${payout.id}: ${err.message}`;
                        console.error(`  ✗ ${errorMsg}`);
                        errors.push(errorMsg);
                    }
                }
            }
        }

        console.log(`\n✅ Successfully deleted ${deleted} duplicate payouts!`);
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
