"use client";
import React, { createContext, useContext, useState, ReactNode, useCallback } from 'react';

type ModalType = 'alert' | 'confirm' | 'success';

interface ModalOptions {
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    isDestructive?: boolean;
    onConfirm?: () => void;
    onCancel?: () => void;
}

interface ModalContextType {
    showModal: (type: ModalType, options: ModalOptions) => void;
    closeModal: () => void;
    modalState: {
        isOpen: boolean;
        type: ModalType;
        options: ModalOptions;
    };
}

const ModalContext = createContext<ModalContextType | undefined>(undefined);

export function ModalProvider({ children }: { children: ReactNode }) {
    const [modalState, setModalState] = useState<{
        isOpen: boolean;
        type: ModalType;
        options: ModalOptions;
    }>({
        isOpen: false,
        type: 'alert',
        options: { title: '', message: '' }
    });

    const showModal = useCallback((type: ModalType, options: ModalOptions) => {
        setModalState({
            isOpen: true,
            type,
            options
        });
    }, []);

    const closeModal = useCallback(() => {
        setModalState(prev => ({ ...prev, isOpen: false }));
    }, []);

    return (
        <ModalContext.Provider value={{ showModal, closeModal, modalState }}>
            {children}
        </ModalContext.Provider>
    );
}

export function useModal() {
    const context = useContext(ModalContext);
    if (context === undefined) {
        throw new Error('useModal must be used within a ModalProvider');
    }
    return context;
}
