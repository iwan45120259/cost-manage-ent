import Papa from 'papaparse';
import * as XLSX from 'xlsx';

// Types
export interface CSVRow {
    projectName: string;
    ownerEmail: string;
    ownerName?: string;
    status?: 'draft' | 'pending' | 'completed';
    transactionDate: string;
    description: string;
    category: 'quotation' | 'billing_note' | 'tax_invoice' | 'receipt' | 'combined_doc' | 'wht_cert';
    amount: string | number;
    expenseType: 'goods' | 'services';
    payeeName?: string;
    payeePercentage?: string | number;
}

export interface ValidationError {
    row: number;
    field: string;
    message: string;
}

export interface ValidationResult {
    valid: boolean;
    errors: ValidationError[];
}

export interface ProjectGroup {
    projectName: string;
    ownerEmail: string;
    ownerName?: string;
    status: 'draft' | 'pending' | 'completed';
    transactions: TransactionData[];
}

export interface TransactionData {
    date: string;
    description: string;
    category: string;
    amount: number;
    expenseType: 'goods' | 'services';
    payeeName?: string;
    payeePercentage?: number;
}

export interface ParseResult {
    success: boolean;
    projects: ProjectGroup[];
    errors: ValidationError[];
    totalRows: number;
    validRows: number;
}

// Parse CSV or Excel file
export async function parseCSV(file: File): Promise<ParseResult> {
    const fileName = file.name.toLowerCase();

    // Check if it's an Excel file
    if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
        return parseExcelFile(file);
    }

    // Otherwise parse as CSV
    return parseCSVFile(file);
}

// Parse Excel file
async function parseExcelFile(file: File): Promise<ParseResult> {
    return new Promise((resolve) => {
        const reader = new FileReader();

        reader.onload = (e) => {
            try {
                const data = new Uint8Array(e.target?.result as ArrayBuffer);
                const workbook = XLSX.read(data, { type: 'array' });

                // Get first sheet
                const firstSheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[firstSheetName];

                // Convert to JSON
                const jsonData = XLSX.utils.sheet_to_json(worksheet, { raw: false }) as CSVRow[];

                // Process the data
                const result = processRows(jsonData);
                resolve(result);
            } catch (error: any) {
                resolve({
                    success: false,
                    projects: [],
                    errors: [{ row: 0, field: 'file', message: `Excel parsing error: ${error.message}` }],
                    totalRows: 0,
                    validRows: 0
                });
            }
        };

        reader.onerror = () => {
            resolve({
                success: false,
                projects: [],
                errors: [{ row: 0, field: 'file', message: 'Failed to read Excel file' }],
                totalRows: 0,
                validRows: 0
            });
        };

        reader.readAsArrayBuffer(file);
    });
}

// Parse CSV file
async function parseCSVFile(file: File): Promise<ParseResult> {
    return new Promise((resolve) => {
        Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            complete: (results) => {
                const rows = results.data as CSVRow[];
                const result = processRows(rows);
                resolve(result);
            },
            error: (error) => {
                resolve({
                    success: false,
                    projects: [],
                    errors: [{ row: 0, field: 'file', message: `CSV parsing error: ${error.message}` }],
                    totalRows: 0,
                    validRows: 0
                });
            }
        });
    });
}

// Process rows (common for both CSV and Excel)
export function processRows(rows: CSVRow[]): ParseResult {
    const errors: ValidationError[] = [];
    const validRows: CSVRow[] = [];

    // Validate each row
    rows.forEach((row, index) => {
        const rowErrors = validateRow(row, index + 2); // +2 for header and 0-index
        if (rowErrors.length > 0) {
            errors.push(...rowErrors);
        } else {
            validRows.push(row);
        }
    });

    // Group by project
    const projects = groupByProject(validRows);

    return {
        success: errors.length === 0,
        projects,
        errors,
        totalRows: rows.length,
        validRows: validRows.length
    };
}

// Validate individual row
export function validateRow(row: CSVRow, rowNumber: number): ValidationError[] {
    const errors: ValidationError[] = [];

    // Required fields
    if (!row.projectName || row.projectName.trim() === '') {
        errors.push({ row: rowNumber, field: 'projectName', message: 'Project name is required' });
    }

    if (!row.ownerEmail || row.ownerEmail.trim() === '') {
        errors.push({ row: rowNumber, field: 'ownerEmail', message: 'Owner email is required' });
    } else if (!isValidEmail(row.ownerEmail)) {
        errors.push({ row: rowNumber, field: 'ownerEmail', message: 'Invalid email format' });
    }

    if (!row.transactionDate || row.transactionDate.trim() === '') {
        errors.push({ row: rowNumber, field: 'transactionDate', message: 'Transaction date is required' });
    } else if (!isValidDate(row.transactionDate)) {
        errors.push({ row: rowNumber, field: 'transactionDate', message: 'Invalid date format (use YYYY-MM-DD or DD/MM/YYYY)' });
    }

    if (!row.amount || row.amount === '') {
        errors.push({ row: rowNumber, field: 'amount', message: 'Amount is required' });
    } else {
        const amount = parseFloat(row.amount.toString());
        if (isNaN(amount) || amount <= 0) {
            errors.push({ row: rowNumber, field: 'amount', message: 'Amount must be a positive number' });
        }
    }

    // Category validation
    const validCategories = ['quotation', 'billing_note', 'tax_invoice', 'receipt', 'combined_doc', 'wht_cert'];
    if (!row.category || !validCategories.includes(row.category)) {
        errors.push({ row: rowNumber, field: 'category', message: `Category must be one of: ${validCategories.join(', ')}` });
    }

    // Expense type validation
    const validExpenseTypes = ['goods', 'services'];
    if (!row.expenseType || !validExpenseTypes.includes(row.expenseType)) {
        errors.push({ row: rowNumber, field: 'expenseType', message: 'Expense type must be "goods" or "services"' });
    }

    // Services validation
    if (row.expenseType === 'services') {
        if (!row.payeeName || row.payeeName.trim() === '') {
            errors.push({ row: rowNumber, field: 'payeeName', message: 'Payee name is required for services' });
        }
        if (row.payeePercentage !== undefined && row.payeePercentage !== '') {
            const percentage = parseFloat(row.payeePercentage.toString());
            if (isNaN(percentage) || percentage < 0 || percentage > 100) {
                errors.push({ row: rowNumber, field: 'payeePercentage', message: 'Payee percentage must be between 0-100' });
            }
        }
    }

    // Status validation
    if (row.status) {
        const validStatuses = ['draft', 'pending', 'completed'];
        if (!validStatuses.includes(row.status)) {
            errors.push({ row: rowNumber, field: 'status', message: 'Status must be "draft", "pending", or "completed"' });
        }
    }

    return errors;
}

// Group rows by project
function groupByProject(rows: CSVRow[]): ProjectGroup[] {
    const projectMap = new Map<string, ProjectGroup>();

    rows.forEach(row => {
        const key = `${row.projectName}|${row.ownerEmail}`;

        if (!projectMap.has(key)) {
            projectMap.set(key, {
                projectName: row.projectName,
                ownerEmail: row.ownerEmail,
                ownerName: row.ownerName,
                status: row.status || 'draft',
                transactions: []
            });
        }

        const project = projectMap.get(key)!;

        // Normalize date to YYYY-MM-DD if it is DD/MM/YYYY
        let normalizedDate = row.transactionDate;
        if (/^\d{2}\/\d{2}\/\d{4}$/.test(normalizedDate)) {
            const [day, month, year] = normalizedDate.split('/');
            normalizedDate = `${year}-${month}-${day}`;
        }

        project.transactions.push({
            date: normalizedDate,
            description: row.description || '',
            category: row.category,
            amount: parseFloat(row.amount.toString()),
            expenseType: row.expenseType,
            payeeName: row.payeeName,
            payeePercentage: row.payeePercentage ? parseFloat(row.payeePercentage.toString()) : undefined
        });
    });

    return Array.from(projectMap.values());
}

// Helper: Validate email format
function isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}

// Helper: Validate date format (YYYY-MM-DD or DD/MM/YYYY)
function isValidDate(dateString: string): boolean {
    // Regex for YYYY-MM-DD
    const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
    // Regex for DD/MM/YYYY
    const thDateRegex = /^\d{2}\/\d{2}\/\d{4}$/;

    if (isoDateRegex.test(dateString)) {
        const date = new Date(dateString);
        return date instanceof Date && !isNaN(date.getTime());
    }

    if (thDateRegex.test(dateString)) {
        const [day, month, year] = dateString.split('/').map(Number);
        const date = new Date(year, month - 1, day);
        return date instanceof Date && !isNaN(date.getTime()) && date.getDate() === day;
    }

    return false;
}
