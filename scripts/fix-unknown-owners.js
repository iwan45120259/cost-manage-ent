/**
 * One-time script to fix projects with "Unknown" owner
 * Run with: node scripts/fix-unknown-owners.js
 */

const admin = require('firebase-admin');
const serviceAccount = require('../serviceAccountKey.json'); // You need to download this from Firebase Console

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

async function fixUnknownOwners() {
    try {
        console.log('🔍 Searching for projects with Unknown owner...');

        // Get all projects with ownerName = "Unknown"
        const projectsSnapshot = await db.collection('projects')
            .where('ownerName', '==', 'Unknown')
            .get();

        if (projectsSnapshot.empty) {
            console.log('✅ No projects with Unknown owner found.');
            return;
        }

        console.log(`📝 Found ${projectsSnapshot.size} projects with Unknown owner`);

        // Get the user with email nateetorn@gmail.com
        const usersSnapshot = await db.collection('users')
            .where('email', '==', 'nateetorn@gmail.com')
            .get();

        if (usersSnapshot.empty) {
            console.error('❌ User nateetorn@gmail.com not found in database');
            return;
        }

        const userData = usersSnapshot.docs[0].data();
        const userId = usersSnapshot.docs[0].id;

        console.log(`👤 Found user: ${userData.displayName} (${userData.email})`);
        console.log(`🔑 User ID: ${userId}`);

        // Update each project
        const batch = db.batch();
        let count = 0;

        projectsSnapshot.forEach((doc) => {
            const projectRef = db.collection('projects').doc(doc.id);
            batch.update(projectRef, {
                createdBy: userId,
                ownerName: userData.displayName || 'Nateetorn Sanprasert',
                ownerEmail: userData.email
            });
            count++;
            console.log(`  ✓ Queued update for project: ${doc.data().projectName}`);
        });

        // Commit the batch
        await batch.commit();
        console.log(`\n✅ Successfully updated ${count} projects!`);
        console.log(`   Owner changed to: ${userData.displayName} (${userData.email})`);

    } catch (error) {
        console.error('❌ Error:', error);
    } finally {
        process.exit();
    }
}

fixUnknownOwners();
