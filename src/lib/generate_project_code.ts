import { getProjects } from './firestore';

/**
 * Generate next project code in sequence (PRJ-001, PRJ-002, etc.)
 */
export async function generateNextProjectCode(): Promise<string> {
    try {
        const projects = await getProjects();

        // Extract existing project codes and find highest number
        let maxNumber = 0;

        for (const project of projects) {
            const p = project as any;
            if (p.projectCode) {
                // Extract number from format "PRJ-XXX"
                const match = p.projectCode.match(/^PRJ-(\d+)$/);
                if (match) {
                    const num = parseInt(match[1], 10);
                    if (num > maxNumber) {
                        maxNumber = num;
                    }
                }
            }
        }

        // Generate next code
        const nextNumber = maxNumber + 1;
        const projectCode = `PRJ-${String(nextNumber).padStart(3, '0')}`;

        return projectCode;
    } catch (error) {
        console.error('Error generating project code:', error);
        throw new Error('Failed to generate project code');
    }
}

/**
 * Check if a project code already exists
 */
export async function isProjectCodeUnique(code: string): Promise<boolean> {
    try {
        const projects = await getProjects();
        return !projects.some((p: any) => p.projectCode === code);
    } catch (error) {
        console.error('Error checking project code uniqueness:', error);
        return false;
    }
}
