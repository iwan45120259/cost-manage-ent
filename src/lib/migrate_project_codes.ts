import { collection, getDocs, updateDoc, doc, query, orderBy } from "firebase/firestore";
import { db } from "./firebase";
import { generateNextProjectCode } from "./generate_project_code";

export async function migrateProjectCodes() {
    try {
        // Get all projects sorted by creation time to assign codes chronologically
        const q = query(collection(db, "projects"), orderBy("createdAt", "asc"));
        const snapshot = await getDocs(q);

        let updateCount = 0;
        let skippedCount = 0;

        // We need to keep track of assigned codes to ensure sequence
        // Actually generateNextProjectCode checks DB, but here we are batch updating
        // so we should generate them manually in sequence relative to existing maximum

        // 1. Find max existing code number
        let maxNumber = 0;
        const projects = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as any));

        for (const p of projects) {
            if (p.projectCode) {
                const match = p.projectCode.match(/^PRJ-(\d+)$/);
                if (match) {
                    const num = parseInt(match[1], 10);
                    if (num > maxNumber) maxNumber = num;
                }
            }
        }

        // 2. Assign codes to projects that don't have one
        for (const project of projects) {
            if (!project.projectCode) {
                maxNumber++;
                const newCode = `PRJ-${String(maxNumber).padStart(3, '0')}`;

                await updateDoc(doc(db, "projects", project.id), {
                    projectCode: newCode
                });
                updateCount++;
                console.log(`Assigned ${newCode} to project ${project.projectName}`);
            } else {
                skippedCount++;
            }
        }

        return {
            success: true,
            updated: updateCount,
            skipped: skippedCount
        };
    } catch (error: any) {
        console.error("Migration failed:", error);
        return {
            success: false,
            error: error.message
        };
    }
}
