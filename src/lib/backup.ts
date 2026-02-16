import {
    getProjects,
    getAllTransactions,
    getAllUsers,
    getPayoutsByProject,
    createProject,
    addTransaction,
    createPayouts,
    createPayoutsPreserveStatus
} from './firestore';

export interface BackupData {
    version: string;
    timestamp: string;
    projects: any[];
    transactions: any[];
    payouts: any[];
    users: any[];
}

/**
 * Export all data as JSON backup
 */
export async function exportAllData(): Promise<BackupData> {
    try {
        const [projects, transactions, users] = await Promise.all([
            getProjects(),
            getAllTransactions(),
            getAllUsers()
        ]);

        // Get all payouts from all projects
        const allPayouts: any[] = [];
        for (const project of projects) {
            const payouts = await getPayoutsByProject(project.id);
            allPayouts.push(...payouts.map((p: any) => ({ ...p, projectId: project.id })));
        }

        const backup: BackupData = {
            version: '1.0',
            timestamp: new Date().toISOString(),
            projects,
            transactions,
            payouts: allPayouts,
            users
        };

        return backup;
    } catch (error) {
        console.error('Export failed:', error);
        throw new Error('Failed to export data');
    }
}

/**
 * Download backup as JSON file
 */
export function downloadBackup(data: BackupData, filename?: string) {
    const jsonStr = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || `backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

/**
 * Import data from backup file
 * WARNING: This will NOT delete existing data, only add new records
 */
export async function importBackupData(
    backup: BackupData,
    userData: { uid: string, displayName: string | null, email: string | null }
): Promise<{
    success: boolean;
    imported: {
        projects: number;
        transactions: number;
        payouts: number;
    };
    skipped: {
        projects: number;
    };
    errors: string[];
}> {
    const errors: string[] = [];
    let projectsImported = 0;
    let transactionsImported = 0;
    let payoutsImported = 0;
    let projectsSkipped = 0;

    try {
        // Validate backup format
        if (!backup.version || !backup.projects || !backup.transactions) {
            throw new Error('Invalid backup format');
        }

        // Get existing projects to check for duplicates
        const existingProjects = await getProjects();

        // Build sets for duplicate checking
        const existingOriginalIds = new Set(
            existingProjects
                .filter((p: any) => p.originalId)
                .map((p: any) => p.originalId)
        );

        // Also check by projectName + ownerEmail combination
        const existingProjectKeys = new Set(
            existingProjects.map((p: any) =>
                `${p.projectName}|${p.ownerEmail || p.createdBy}`
            )
        );

        // Check by projectCode
        const existingProjectCodes = new Set(
            existingProjects
                .filter((p: any) => p.projectCode)
                .map((p: any) => p.projectCode)
        );



        // Import Projects - preserve original owner
        const projectIdMap = new Map<string, string>(); // old ID -> new ID
        for (const project of backup.projects) {
            try {
                const oldId = project.id;
                const projectKey = `${project.projectName}|${project.ownerEmail || userData.email}`;

                const projectCode = project.projectCode;

                // Check if this project was already imported (by originalId or by name+owner or by projectCode)
                if (existingOriginalIds.has(oldId)) {
                    errors.push(`Project "${project.projectName}": Already imported by ID (skipped)`);
                    projectsSkipped++;
                    continue;
                }

                if (projectCode && existingProjectCodes.has(projectCode)) {
                    errors.push(`Project "${project.projectName}": Duplicate Project Code ${projectCode} (skipped)`);
                    projectsSkipped++;
                    continue;
                }

                if (existingProjectKeys.has(projectKey)) {
                    errors.push(`Project "${project.projectName}": Duplicate name and owner (skipped)`);
                    projectsSkipped++;
                    continue;
                }

                delete project.id; // Let Firestore generate new ID

                // Preserve original owner data if it exists
                const ownerData = {
                    uid: userData.uid, // Use importer's UID for createdBy (required for permissions)
                    displayName: project.ownerName || userData.displayName,
                    email: project.ownerEmail || userData.email
                };

                const newProjectId = await createProject(
                    {
                        ...project,
                        createdAt: new Date(),
                        importedAt: new Date(),
                        originalId: oldId,
                        // Preserve original owner info
                        ownerName: project.ownerName || userData.displayName || 'Unknown',
                        ownerEmail: project.ownerEmail || userData.email || 'unknown@example.com'
                    },
                    ownerData
                );
                projectIdMap.set(oldId, newProjectId);
                projectsImported++;
            } catch (err: any) {
                errors.push(`Project "${project.projectName}": ${err.message}`);
            }
        }

        // Import Transactions
        for (const transaction of backup.transactions) {
            try {
                const oldProjectId = transaction.projectId;
                const newProjectId = projectIdMap.get(oldProjectId);

                if (!newProjectId) {
                    errors.push(`Transaction "${transaction.name}": Project not found`);
                    continue;
                }

                delete transaction.id;
                await addTransaction(newProjectId, {
                    ...transaction,
                    projectId: newProjectId,
                    createdAt: new Date()
                });
                transactionsImported++;
            } catch (err: any) {
                errors.push(`Transaction "${transaction.name}": ${err.message}`);
            }
        }

        // Import Payouts
        if (backup.payouts && backup.payouts.length > 0) {
            for (const payout of backup.payouts) {
                try {
                    const oldProjectId = payout.projectId;
                    const newProjectId = projectIdMap.get(oldProjectId);

                    if (!newProjectId) {
                        errors.push(`Payout: Project not found`);
                        continue;
                    }

                    delete payout.id;
                    // Use createPayoutsPreserveStatus to keep original status
                    const project = backup.projects.find(p => projectIdMap.get(p.id) === newProjectId);
                    await createPayoutsPreserveStatus(newProjectId, project?.projectName || 'Unknown', [{
                        ...payout,
                        createdAt: new Date()
                    }]);
                    payoutsImported++;
                } catch (err: any) {
                    errors.push(`Payout: ${err.message}`);
                }
            }
        }

        return {
            success: errors.length === 0,
            imported: {
                projects: projectsImported,
                transactions: transactionsImported,
                payouts: payoutsImported
            },
            skipped: {
                projects: projectsSkipped
            },
            errors
        };
    } catch (error: any) {
        return {
            success: false,
            imported: {
                projects: 0,
                transactions: 0,
                payouts: 0
            },
            skipped: {
                projects: 0
            },
            errors: [error.message]
        };
    }
}

/**
 * Parse uploaded backup file
 */
export function parseBackupFile(file: File): Promise<BackupData> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = JSON.parse(e.target?.result as string);
                resolve(data);
            } catch (error) {
                reject(new Error('Invalid JSON file'));
            }
        };
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsText(file);
    });
}
