import { useState, useEffect, useRef } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { MoveUp, MoveDown, Trash2, Plus, Calendar as CalendarIcon, Clock, Send, ChevronLeft, ChevronRight, Loader2, Info, LayoutTemplate, Type, History, Filter, Search, MoreVertical, Edit2, Crop } from "lucide-react";
import { getProxiedUrl } from "@/lib/imageProxy";

import { useStore, Client } from "@/lib/store-context";
import { getClientSocialAccounts } from "@/lib/socialAccounts";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { ImageEditor } from "@/components/features/ImageEditor";
import { CoverPickerModal } from "@/components/features/CoverPickerModal";
import { uploadFile, uploadImage } from "@/lib/supabase";
import { 
    fetchSchedulerImagesAction, 
    updateSchedulerRecordAction, 
    deleteSchedulerImageAction, 
    insertSchedulerPostAction,
    updateGroupFormatAction,
    fetchAllScheduledPostsAction,
    getOrCreateIdentificadorAction,
    checkVehicleNameUniquenessAction
} from "@/app/actions/scheduler";
import { cn } from "@/lib/utils";
import { 
    processScheduledPosts, 
    checkSchedulingConflicts, 
    ScheduledPost, 
    SchedulingConflict, 
    POST_TYPE_CONFIG,
    getPostDelay 
} from "@/lib/schedulingUtils";

interface PostImage {
    id: number;
    created_at: string;
    nome_empresa: string;
    imagem: string; // URL
    formato: string;
    descricao: string | null;
    publicado: boolean;
    veiculo_gerado: string | null;
    data_agendamento: string | null;
    ordem: number;
}

interface GroupedPost {
    id: string; // Unique ID for the group
    veiculo_gerado: string;
    formato: string;
    images: PostImage[];
    caption: string;
    postType: string;
    created_at: string;
    reelsCover?: string;
}

export function SoldPostScheduler({ client }: { client: Client }) {
    const { clients } = useStore();
    const [groupedPosts, setGroupedPosts] = useState<GroupedPost[]>([]);
    const [loading, setLoading] = useState(true);
    const [viewFilter, setViewFilter] = useState<"FEED" | "STORY" | "REELS">("FEED");

    // Scheduling State
    const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
    const [currentPost, setCurrentPost] = useState<GroupedPost | null>(null);
    const [scheduleDate, setScheduleDate] = useState("");
    const [scheduleTime, setScheduleTime] = useState("");
    const [selectedAccountId, setSelectedAccountId] = useState("");
    const [isScheduling, setIsScheduling] = useState(false);
    const [allScheduledPosts, setAllScheduledPosts] = useState<ScheduledPost[]>([]);
    const [conflicts, setConflicts] = useState<SchedulingConflict[]>([]);

    const regularClientMatch = clients.find(c => c.name.toLowerCase() === client.name.toLowerCase()) || client;
    const socialAccounts = getClientSocialAccounts(regularClientMatch);

    const isVideo = (url: string) => {
        if (!url) return false;
        const videoExtensions = ['.mp4', '.mov', '.webm', '.ogg', '.m4v'];
        return videoExtensions.some(ext => url.toLowerCase().endsWith(ext));
    };

    // Carousel State
    const [carouselIndices, setCarouselIndices] = useState<Record<string, number>>({});

    // Manual Post State
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [newPostFormat, setNewPostFormat] = useState<"FEED" | "STORY" | "REELS">("FEED");
    const [newPostType, setNewPostType] = useState("ESTATICA");
    const [newPostVehicle, setNewPostVehicle] = useState("");

    // Sequential Editing State
    const [editQueue, setEditQueue] = useState<File[]>([]);
    const [isEditorOpen, setIsEditorOpen] = useState(false);
    const [currentEditBase64, setCurrentEditBase64] = useState<string | null>(null);
    const [activePostId, setActivePostId] = useState<string | null>(null);

    // Upload Progress State
    const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});

    // Cover Picker State
    const [isCoverPickerOpen, setIsCoverPickerOpen] = useState(false);
    const [coverPickerPost, setCoverPickerPost] = useState<GroupedPost | null>(null);

    // Caption Saving State
    const [savingCaptions, setSavingCaptions] = useState<Record<string, boolean>>({});

    // Vehicle Saving State
    const [savingVehicle, setSavingVehicle] = useState<Record<string, boolean>>({});
    const [vehicleErrors, setVehicleErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        fetchImages();
    }, [client.name]);

    const fetchImages = async () => {
        setLoading(true);
        try {
            const result = await fetchSchedulerImagesAction(client.name, true);

            if (!result.success) throw new Error(result.error);

            const rawImages = (result.data || []) as PostImage[];

            // Enforce strict client-side filtering to only include sold posts
            const filteredImages = rawImages.filter(img => {
                return img.formato && img.formato.toUpperCase().startsWith("VENDIDO ");
            });

            // Group by veiculo_gerado and formato
            const groups: Record<string, GroupedPost> = {};

            filteredImages.forEach(img => {
                const originalFormat = img.formato || "VENDIDO FEED";
                // Map VENDIDO FEED -> FEED and VENDIDO STORIES -> STORY for UI filtering
                const uiFormat = (originalFormat === 'VENDIDO STORIES' || originalFormat === 'STORIES' || originalFormat === 'STORY') ? 'STORY' : (originalFormat === 'VENDIDO REELS' || originalFormat === 'REELS' ? 'REELS' : 'FEED');
                
                // If the image has no vehicle, we use its own ID to ensure it stays separate from others.
                // This satisfies the requirement that each row in the generator (which has no vehicle by default) 
                // becomes its own individual post named "Vendido {id}".
                const hasVehicle = img.veiculo_gerado && img.veiculo_gerado.trim() !== "" && img.veiculo_gerado.trim().toLowerCase() !== "sem veículo";
                const vehicleName = hasVehicle ? img.veiculo_gerado!.trim() : `Vendido ${img.id}`;
                const groupingVehicle = hasVehicle ? vehicleName : `ID:${img.id}`;
                const key = `${groupingVehicle}-${originalFormat}`;

                let cleanCaption = img.descricao || "";

                if (!groups[key]) {
                    groups[key] = {
                        id: key,
                        veiculo_gerado: vehicleName,
                        formato: originalFormat, // Keep original for webhook
                        images: [],
                        caption: cleanCaption,
                        postType: originalFormat === "VENDIDO REELS" || originalFormat === "REELS"
                            ? "REELS"
                            : (uiFormat === "FEED"
                                ? (hasVehicle && filteredImages.filter(i => (i.veiculo_gerado || `ID:${i.id}`) === groupingVehicle && i.formato === originalFormat).length > 1 ? "CARROSSEL" : "ESTATICA")
                                : "IMAGEM"),
                        created_at: img.created_at
                    };
                }
                groups[key].images.push(img);
                if (img.descricao?.includes("REELS_COVER:")) {
                    const match = img.descricao.match(/REELS_COVER:(https?:\/\/\S+)/);
                    if (match) groups[key].reelsCover = match[1];
                }
            });

            // Sort images inside each group: if orders are customized/manually set, respect them; otherwise sort by created_at
            Object.values(groups).forEach(group => {
                const hasManualOrder = group.images.some(img => (img.ordem !== undefined && img.ordem !== null && img.ordem > 0));
                if (hasManualOrder) {
                    group.images.sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
                } else {
                    group.images.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
                }
            });

            setGroupedPosts(Object.values(groups));
        } catch (error) {
            console.error("Error fetching images:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleBlurVehicleName = async (post: GroupedPost, newName: string) => {
        const trimmed = newName.trim();
        const oldName = post.veiculo_gerado;

        // If it didn't change, do nothing
        if (trimmed === (oldName === "Sem Veículo" ? "" : oldName)) {
            return;
        }

        if (!trimmed) {
            setVehicleErrors(prev => ({ ...prev, [post.id]: "O nome do veículo é obrigatório." }));
            return;
        }

        if (trimmed.toLowerCase() === "sem veículo") {
            setVehicleErrors(prev => ({ ...prev, [post.id]: "Nome inválido." }));
            return;
        }

        setSavingVehicle(prev => ({ ...prev, [post.id]: true }));
        setVehicleErrors(prev => ({ ...prev, [post.id]: "" }));

        try {
            const imageIds = post.images.map(img => img.id).filter(id => typeof id === 'number') as number[];

            // 1. Check uniqueness locally
            const isDuplicateLocal = groupedPosts.some(
                p => p.id !== post.id && p.veiculo_gerado.trim().toLowerCase() === trimmed.toLowerCase()
            );

            if (isDuplicateLocal) {
                setVehicleErrors(prev => ({ ...prev, [post.id]: "Este nome já está em uso localmente." }));
                setSavingVehicle(prev => ({ ...prev, [post.id]: false }));
                return;
            }

            // 2. Check uniqueness in database (excluding these image IDs)
            if (imageIds.length > 0) {
                const uniqueCheck = await checkVehicleNameUniquenessAction(client.name, trimmed, imageIds);
                if (!uniqueCheck.success) {
                    setVehicleErrors(prev => ({ ...prev, [post.id]: "Erro ao verificar no banco." }));
                    setSavingVehicle(prev => ({ ...prev, [post.id]: false }));
                    return;
                }

                if (!uniqueCheck.isUnique) {
                    setVehicleErrors(prev => ({ ...prev, [post.id]: "Este veículo já existe no banco." }));
                    setSavingVehicle(prev => ({ ...prev, [post.id]: false }));
                    return;
                }
            }

            // 3. If unique, update database
            if (imageIds.length > 0) {
                const result = await updateSchedulerRecordAction(imageIds, { veiculo_gerado: trimmed });
                if (!result.success) {
                    setVehicleErrors(prev => ({ ...prev, [post.id]: "Erro ao salvar no banco." }));
                    setSavingVehicle(prev => ({ ...prev, [post.id]: false }));
                    return;
                }
            }

            // Update state locally
            setGroupedPosts(prev => prev.map(p => {
                if (p.id === post.id) {
                    return { ...p, veiculo_gerado: trimmed };
                }
                return p;
            }));

            // Force reload to regroup properly
            await fetchImages();

        } catch (error) {
            console.error("Error saving vehicle name:", error);
            setVehicleErrors(prev => ({ ...prev, [post.id]: "Erro ao salvar." }));
        } finally {
            setSavingVehicle(prev => ({ ...prev, [post.id]: false }));
        }
    };

    const handleOpenModal = async (post: GroupedPost) => {
        setCurrentPost(post);
        setScheduleDate("");
        setScheduleTime("");
        setSelectedAccountId(socialAccounts.length === 1 ? socialAccounts[0].id : "");
        setConflicts([]);
        setIsScheduleModalOpen(true);
        
        // Fetch all scheduled posts to check for conflicts via server action
        const rawPosts = await fetchAllScheduledPostsAction();
        const processedPosts = processScheduledPosts(rawPosts);
        setAllScheduledPosts(processedPosts);
    };

    // Conflict Check Effect
    useEffect(() => {
        if (currentPost && scheduleDate && scheduleTime) {
            const proposedTime = new Date(`${scheduleDate}T${scheduleTime}:00`);
            const currentPostIds = currentPost.images.map(img => img.id).filter(id => typeof id === 'number') as number[];
             const foundConflicts = checkSchedulingConflicts(
                proposedTime,
                currentPost.postType,
                allScheduledPosts,
                currentPostIds,
                (client as any).divisao_developrs
            );
            setConflicts(foundConflicts);
        } else {
            setConflicts([]);
        }
    }, [scheduleDate, scheduleTime, currentPost, allScheduledPosts]);

    const nextImage = (postId: string, total: number) => {
        setCarouselIndices(prev => ({
            ...prev,
            [postId]: ((prev[postId] || 0) + 1) % total
        }));
    };

    const prevImage = (postId: string, total: number) => {
        setCarouselIndices(prev => ({
            ...prev,
            [postId]: ((prev[postId] || 0) - 1 + total) % total
        }));
    };

    const updateCaptionBase = async (postId: string, newCaption: string) => {
        setSavingCaptions(prev => ({ ...prev, [postId]: true }));
        
        setGroupedPosts(prev => prev.map(p => p.id === postId ? { ...p, caption: newCaption } : p));

        const post = groupedPosts.find(p => p.id === postId);
        if (post) {
            const imageIds = post.images.map(img => img.id).filter(id => typeof id === 'number') as number[];
            if (imageIds.length > 0) {
                const result = await updateSchedulerRecordAction(imageIds, { descricao: newCaption });
                if (!result.success) console.error("Error updating caption in server:", result.error);
            }
        }
        setSavingCaptions(prev => ({ ...prev, [postId]: false }));
    };

    // Debounced caption update
    const captionTimeoutRef = useRef<Record<string, NodeJS.Timeout>>({});
    const updateCaption = (postId: string, newCaption: string) => {
        // Update local state immediately
        setGroupedPosts(prev => prev.map(p => p.id === postId ? { ...p, caption: newCaption } : p));
        setSavingCaptions(prev => ({ ...prev, [postId]: true }));

        // Debounce DB sync
        if (captionTimeoutRef.current[postId]) clearTimeout(captionTimeoutRef.current[postId]);
        captionTimeoutRef.current[postId] = setTimeout(() => {
            updateCaptionBase(postId, newCaption);
        }, 2000); // Increased to 2s, handleSchedule will force it
    };

    const updatePostType = (postId: string, newType: string) => {
        const post = groupedPosts.find(p => p.id === postId);
        if (post && newType !== "CARROSSEL" && newType !== "REELS" && post.images.length > 1) {
            alert(`Para mudar para ${newType}, você deve remover as outras imagens e deixar apenas uma.`);
            return;
        }
        if (post && newType === "REELS" && post.images.filter(img => isVideo(img.imagem)).length > 1) {
            alert(`Para Reels, você deve ter apenas um vídeo. Remova os vídeos extras.`);
            return;
        }
        setGroupedPosts(prev => prev.map(p => p.id === postId ? { ...p, postType: newType } : p));

        // Persist format change via server
        const newFormat = newType === "REELS" ? "VENDIDO REELS" : (post?.formato === "VENDIDO REELS" ? "VENDIDO FEED" : post?.formato || "VENDIDO FEED");
        if (post) {
            // If the post is grouped by ID (no real vehicle), we must use that ID name for the update criteria
            const vehicleQuery = post.veiculo_gerado === "Sem Veículo" ? `ID:${post.images[0]?.id}` : post.veiculo_gerado;
            updateGroupFormatAction(client.name, vehicleQuery, post.formato, newFormat)
                .then(result => {
                    if (!result.success) console.error("Error updating format in server:", result.error);
                    else {
                        setGroupedPosts(prev => prev.map(p => p.id === postId ? { ...p, formato: newFormat } : p));
                    }
                });
        }
    };

    const moveImage = async (postId: string, fromIndex: number, toIndex: number) => {
        setGroupedPosts(prev => {
            const newPosts = prev.map(p => {
                if (p.id !== postId) return p;
                const newImages = [...p.images];
                const [movedItem] = newImages.splice(fromIndex, 1);
                newImages.splice(toIndex, 0, movedItem);

                // Update orders in memory
                const reorderedImages = newImages.map((img, idx) => ({ ...img, ordem: idx }));

                // Persist order via server
                Promise.all(reorderedImages.map(img =>
                    updateSchedulerRecordAction(img.id as number, { ordem: img.ordem })
                )).catch(err => console.error("Error updating order in server:", err));

                return { ...p, images: reorderedImages };
            });
            return newPosts;
        });
        // Reset index to ensure we stay on the moved image or visible area
        setCarouselIndices(prev => ({ ...prev, [postId]: toIndex }));
    };

    const prepareNextInQueue = async (file: File) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            if (e.target?.result) {
                setCurrentEditBase64(e.target.result as string);
                setIsEditorOpen(true);
            }
        };
        reader.readAsDataURL(file);
    };

    const handleUploadFile = async (postId: string, file: File, isCover: boolean = false, customOrder?: number) => {
        setIsScheduling(true);
        setUploadProgress(prev => ({ ...prev, [postId]: 0 }));
        try {
            // Use client-side direct upload to bypass Next.js 1MB Server Action payload limit for large videos
            const publicUrl = await uploadFile(file, 'temp-files', '', (progress) => {
                setUploadProgress(prev => ({ ...prev, [postId]: progress }));
            });
            
            if (publicUrl) {
                const post = groupedPosts.find(p => p.id === postId);
                if (!post) return null;

                const nextOrder = customOrder !== undefined ? customOrder : post.images.length;

                const result = await insertSchedulerPostAction([{
                    nome_empresa: client.name,
                    imagem: publicUrl,
                    formato: post.formato,
                    descricao: isCover ? `REELS_COVER:${publicUrl}` : post.caption,
                    publicado: false,
                    // If the post has no vehicle, we link the new image to the first image of the post
                    veiculo_gerado: post.veiculo_gerado === "Sem Veículo" ? `ID:${post.images[0]?.id}` : post.veiculo_gerado,
                    adicionado_manualmente: true,
                    ordem: nextOrder
                }]);

                if (!result.success) throw new Error(result.error);

                if (result.data && result.data[0]) {
                    const dbImg = result.data[0] as PostImage;
                    setGroupedPosts(prev => prev.map(p => {
                        if (p.id === postId) {
                            const newImages = [...p.images, dbImg];
                            return {
                                ...p,
                                images: newImages,
                                postType: (p.formato === "FEED" || p.formato === "VENDIDO FEED") && newImages.length > 1 && p.postType !== "REELS" ? "CARROSSEL" : p.postType
                            };
                        }
                        return p;
                    }));
                setCarouselIndices(prev => ({ ...prev, [postId]: post.images.length }));
                return dbImg;
                }
            }
            return null;
        } catch (error) {
            console.error("Error uploading file:", error);
            alert("Erro ao fazer upload do arquivo.");
            return null;
        } finally {
            setIsScheduling(false);
            setUploadProgress(prev => {
                const n = { ...prev };
                delete n[postId];
                return n;
            });
        }
    };

    const handleSelectCover = async (postId: string, imageBase64: string) => {
        setIsScheduling(true);
        setUploadProgress(prev => ({ ...prev, [postId]: 0 }));
        try {
            const post = groupedPosts.find(p => p.id === postId);
            if (!post) return;

            const publicUrl = await uploadImage(imageBase64, 'temp-files');
            if (publicUrl) {
                const nextOrder = post.images.length;
                const result = await insertSchedulerPostAction([{
                    nome_empresa: client.name,
                    imagem: publicUrl,
                    formato: post.formato,
                    descricao: `REELS_COVER:${publicUrl}`,
                    publicado: false,
                    veiculo_gerado: post.veiculo_gerado === "Sem Veículo" ? `ID:${post.images[0]?.id}` : post.veiculo_gerado,
                    adicionado_manualmente: true,
                    ordem: nextOrder
                }]);

                if (!result.success) throw new Error(result.error);

                if (result.data && result.data[0]) {
                    const dbImg = result.data[0] as PostImage;
                    setGroupedPosts(prev => prev.map(p => {
                        if (p.id === postId) {
                            const newImages = [...p.images, dbImg];
                            return {
                                ...p,
                                images: newImages,
                                postType: p.postType
                            };
                        }
                        return p;
                    }));
                }
            }
        } catch (error) {
            console.error("Error setting cover:", error);
            alert("Erro ao salvar a capa do Reels.");
        } finally {
            setIsScheduling(false);
            setUploadProgress(prev => {
                const n = { ...prev };
                delete n[postId];
                return n;
            });
        }
    };

    const handleAddImage = async (postId: string, files: FileList | null) => {
        if (!files || files.length === 0) return;

        const post = groupedPosts.find(p => p.id === postId);
        if (!post) return;

        const filesArray = Array.from(files);

        // Validation based on post type
        if (post.postType !== "CARROSSEL" && filesArray.length > 1) {
            alert("Este tipo de postagem aceita apenas uma imagem/vídeo. Mude para CARROSSEL para adicionar mais.");
            return;
        }

        if (post.postType !== "CARROSSEL" && post.images.length >= 1) {
            alert("Este tipo de postagem aceita apenas uma imagem/vídeo. Mude para CARROSSEL para adicionar mais.");
            return;
        }

        // Handle multiple files
        if (filesArray.length > 0) {
            // Carrossel só aceita imagens — rejeitar vídeos
            if (post.postType === "CARROSSEL") {
                const hasVideos = filesArray.some(f => isVideo(f.name));
                if (hasVideos) {
                    alert("Carrossel aceita apenas imagens. Remova os vídeos selecionados.");
                    return;
                }
            }

            const images = filesArray.filter(f => !isVideo(f.name));
            const videos = filesArray.filter(f => isVideo(f.name));

            // 1. Process videos (upload directly) — apenas para tipos não-carrossel
            if (videos.length > 0) {
                setIsScheduling(true);
                setUploadProgress(prev => ({ ...prev, [postId]: 0 }));
                
                try {
                    let completedCount = 0;
                    for (const file of videos) {
                        await handleUploadFile(postId, file);
                        completedCount++;
                        const totalProgress = Math.round((completedCount * 100) / videos.length);
                        setUploadProgress(prev => ({ ...prev, [postId]: totalProgress }));
                    }
                } catch (err) {
                    console.error("Error uploading videos:", err);
                } finally {
                    setIsScheduling(false);
                }
            }

            // 2. Process images (sequential editor)
            if (images.length > 0) {
                setEditQueue(images);
                setActivePostId(postId);
                await prepareNextInQueue(images[0]);
            }
        }
    };

    const handleSaveEditedImage = async (croppedBase64: string) => {
        if (!activePostId) return;

        const post = groupedPosts.find(p => String(p.id) === String(activePostId));
        if (!post) return;

        setIsScheduling(true); // Loading state
        try {
            const publicUrl = await uploadImage(croppedBase64, 'temp-files');
            if (publicUrl) {
                const nextOrder = post.images.length;

                const result = await insertSchedulerPostAction([{
                    nome_empresa: client.name,
                    imagem: publicUrl,
                    formato: post.formato,
                    descricao: post.caption,
                    publicado: false,
                    veiculo_gerado: post.veiculo_gerado === "Sem Veículo" ? `ID:${post.images[0]?.id}` : post.veiculo_gerado,
                    adicionado_manualmente: true,
                    ordem: nextOrder
                }]);

                if (!result.success) throw new Error(result.error);

                if (result.data && result.data[0]) {
                    const dbImg = result.data[0] as PostImage;
                    setGroupedPosts(prev => prev.map(p => {
                        if (String(p.id) === String(activePostId)) {
                            const newImages = [...p.images, dbImg];
                            return {
                                ...p,
                                images: newImages,
                                postType: (p.formato === "FEED" || p.formato === "VENDIDO FEED") && newImages.length > 1 && p.postType !== "REELS" ? "CARROSSEL" : p.postType
                            };
                        }
                        return p;
                    }));
                    // Show the newly added image (last one)
                    setCarouselIndices(prev => ({ ...prev, [String(activePostId)]: post.images.length }));
                }
            }
        } catch (error) {
            console.error("Error saving edited image:", error);
            alert("Erro ao salvar imagem.");
        } finally {
            setIsScheduling(false);
            
            // Critical Fix: Always close the editor after an action
            setIsEditorOpen(false);
            setCurrentEditBase64(null);

            // Handle the queue progression
            const newQueue = [...editQueue];
            newQueue.shift();
            setEditQueue(newQueue);
            
            if (newQueue.length > 0) {
                // If more images, reopen for the next one after a tiny delay
                setTimeout(() => {
                    prepareNextInQueue(newQueue[0]);
                }, 100);
            } else {
                setActivePostId(null);
            }
        }
    };

    const removeImageFromPost = async (postId: string, imgIndex: number) => {
        const post = groupedPosts.find(p => p.id === postId);
        if (!post) return;

        const imgToDelete = post.images[imgIndex];

        // Delete from DB if it has a real ID
        if (typeof imgToDelete.id === 'number') {
            const result = await deleteSchedulerImageAction(imgToDelete.id);
            if (!result.success) {
                console.error("Error deleting image from server:", result.error);
                return;
            }
        }

        setGroupedPosts(prev => prev.map(p => {
            if (p.id !== postId) return p;
            if (p.images.length <= 1) {
                // Keep the group but empty (so user can add more or title stays)
                return { ...p, images: [] };
            }
            const newImages = [...p.images];
            newImages.splice(imgIndex, 1);
            return { ...p, images: newImages };
        }));
        setCarouselIndices(prev => ({ ...prev, [postId]: 0 }));
    };

    const handleCreateManualPost = () => {
        if (!newPostVehicle.trim()) {
            alert("O nome do veículo / título é obrigatório.");
            return;
        }

        // Validar unicidade do nome do veículo na lista de posts existentes
        const vehicleTrimmed = newPostVehicle.trim().toLowerCase();
        const isDuplicate = groupedPosts.some(
            p => p.veiculo_gerado.trim().toLowerCase() === vehicleTrimmed
        );
        if (isDuplicate) {
            alert(`Já existe uma postagem com o veículo "${newPostVehicle.trim()}". O nome do veículo deve ser único.`);
            return;
        }

        const id = `manual-${Date.now()}`;
        const newPost: GroupedPost = {
            id,
            veiculo_gerado: newPostVehicle.trim(),
            formato: newPostFormat === "REELS" ? "VENDIDO REELS" : (newPostFormat === "STORY" ? "VENDIDO STORIES" : "VENDIDO FEED"),
            images: [],
            caption: client.captionTemplate || "",
            postType: newPostType,
            created_at: new Date().toISOString()
        };
        setGroupedPosts(prev => [newPost, ...prev]);
        setViewFilter(newPostFormat);
        setIsCreateModalOpen(false);
        setNewPostVehicle("");
    };

    const handleSchedule = async (isInstant: boolean = false) => {
        if (!currentPost) return;

        const webhookAgendar = "https://criadordigital-n8n-webhook.5rqumh.easypanel.host/webhook/publicacoes-postagens-vendidos-novo";

        const selectedAccount = socialAccounts.length === 1
            ? socialAccounts[0]
            : socialAccounts.find(a => a.id === selectedAccountId);

        if (!selectedAccount) {
            alert(
                socialAccounts.length > 1
                    ? "Selecione em qual página (Facebook / Instagram) deseja realizar a publicação."
                    : "Não tem todas informações de ids e token necessarias para fazer a publicação."
            );
            return;
        }

        if (!selectedAccount.facebookId || !selectedAccount.instagramId || !selectedAccount.token) {
            alert(`A página "${selectedAccount.nome}" não tem todas informações de Facebook ID, Instagram ID e Token necessárias para fazer a publicação.`);
            return;
        }

        if (!isInstant && (!scheduleDate || !scheduleTime)) {
            alert("Selecione data e hora.");
            return;
        }

        setIsScheduling(true);
        try {
            // Force save caption if pending
            if (captionTimeoutRef.current[currentPost.id]) {
                clearTimeout(captionTimeoutRef.current[currentPost.id]);
                delete captionTimeoutRef.current[currentPost.id];
                await updateCaptionBase(currentPost.id, currentPost.caption);
            }

            // Respect Brasilia Timezone (UTC-3)
            let scheduledDateTime: Date;
            if (isInstant) {
                scheduledDateTime = new Date();
            } else {
                scheduledDateTime = new Date(`${scheduleDate}T${scheduleTime}:00`);
            }

            // Bloquear se houver conflito de agendamento (somente no agendamento programado)
            if (!isInstant) {
                const currentPostIds = currentPost.images.map(img => img.id).filter(id => typeof id === 'number') as number[];
                const foundConflicts = checkSchedulingConflicts(
                    scheduledDateTime,
                    currentPost.postType,
                    allScheduledPosts,
                    currentPostIds,
                    (client as any).divisao_developrs
                );
                if (foundConflicts.length > 0) {
                    alert(`Não é possível agendar. Conflito detectado:\n${foundConflicts[0].reason}`);
                    setIsScheduling(false);
                    return;
                }
            }

            const sortedImagesList = [...currentPost.images];
            const hasManualOrder = sortedImagesList.some(img => (img.ordem !== undefined && img.ordem !== null && img.ordem > 0));
            if (hasManualOrder) {
                sortedImagesList.sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
            } else {
                sortedImagesList.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
            }

            const imageIds = sortedImagesList.map(img => img.id).filter(Boolean) as number[];
            const identificadorVeiculo = await getOrCreateIdentificadorAction(imageIds);

            if (isInstant) {
                // 1. Salva data_agendamento, ordem e credenciais ANTES do webhook para evitar condição de corrida com o n8n
                for (let i = 0; i < sortedImagesList.length; i++) {
                    const img = sortedImagesList[i];
                    const result = await updateSchedulerRecordAction(img.id as number, {
                        data_agendamento: scheduledDateTime.toISOString(),
                        publicado: false,
                        publicado_instagram: false,
                        webhook_disparado: true,
                        descricao: currentPost.caption,
                        ordem: i,
                        identificador_veiculo: identificadorVeiculo,
                        id_facebook: selectedAccount.facebookId,
                        id_instagram: selectedAccount.instagramId,
                        token: selectedAccount.token,
                        nome_pagina: selectedAccount.nome
                    });
                    if (!result.success) console.error("Error updating image order:", result.error);
                }

                const payload = {
                    client: client.name,
                    facebook_id: selectedAccount.facebookId,
                    instagram_id: selectedAccount.instagramId,
                    id_facebook: selectedAccount.facebookId,
                    id_instagram: selectedAccount.instagramId,
                    token: selectedAccount.token,
                    nome_pagina: selectedAccount.nome,
                    images: sortedImagesList.map(img => img.imagem),
                    video: sortedImagesList.find(img => isVideo(img.imagem))?.imagem,
                    reels_cover: sortedImagesList.find(img => !isVideo(img.imagem))?.imagem,
                    description: currentPost.caption,
                    format: currentPost.formato,
                    post_type: currentPost.postType,
                    scheduled_at: scheduledDateTime.toISOString(),
                    scheduled_at_local: "",
                    timezone: "America/Sao_Paulo",
                    timezone_offset: scheduledDateTime.getTimezoneOffset(),
                    is_carousel: currentPost.postType === "CARROSSEL",
                    veiculo_gerado: currentPost.veiculo_gerado,
                    identificador_veiculo: identificadorVeiculo
                };

                const res = await fetch("/api/proxy-webhook", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        url: webhookAgendar,
                        payload: payload
                    })
                });

                if (!res.ok) {
                    await updateSchedulerRecordAction(imageIds, { webhook_disparado: false });
                    throw new Error("Falha ao enviar para o webhook");
                }
            } else {
                // Scheduling for later: Update DB details and save sequential order index + selected page credentials
                for (let i = 0; i < sortedImagesList.length; i++) {
                    const img = sortedImagesList[i];
                    const result = await updateSchedulerRecordAction(img.id as number, {
                        data_agendamento: scheduledDateTime.toISOString(),
                        publicado: false,
                        publicado_instagram: false,
                        webhook_disparado: false,
                        descricao: currentPost.caption,
                        ordem: i,
                        identificador_veiculo: identificadorVeiculo,
                        id_facebook: selectedAccount.facebookId,
                        id_instagram: selectedAccount.instagramId,
                        token: selectedAccount.token,
                        nome_pagina: selectedAccount.nome
                    });
                    if (!result.success) throw new Error(result.error);
                }
            }

            // Remove from local state
            setGroupedPosts(prev => prev.filter(p => p.id !== currentPost.id));

            alert(isInstant ? "Postagem enviada com sucesso!" : "Agendamento realizado com sucesso! O post será processado automaticamente no horário selecionado.");
            setIsScheduleModalOpen(false);
            setScheduleDate("");
            setScheduleTime("");
            setCurrentPost(null);

        } catch (error) {
            console.error("Scheduling error:", error);
            alert("Erro ao realizar a operação: " + (error as Error).message);
        } finally {
            setIsScheduling(false);
        }
    };

    if (loading) {
        return (
            <div className="flex justify-center items-center h-64">
                <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
            </div>
        );
    }

    const filteredPosts = groupedPosts.filter(p => {
        const uiFormat = (p.formato === 'VENDIDO STORIES' || p.formato === 'STORIES' || p.formato === 'STORY') ? 'STORY' : (p.formato === 'VENDIDO REELS' || p.formato === 'REELS' ? 'REELS' : 'FEED');
        return uiFormat === viewFilter;
    });

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <div className="flex bg-white/5 p-1 rounded-lg border border-white/10">
                    <button
                        onClick={() => setViewFilter("FEED")}
                        className={`px-6 py-1.5 text-xs font-bold rounded-md transition-all ${viewFilter === "FEED" ? "bg-indigo-600 text-white shadow-lg" : "text-gray-400 hover:text-white"}`}
                    >
                        FEED
                    </button>
                    <button
                        onClick={() => setViewFilter("REELS")}
                        className={`px-6 py-1.5 text-xs font-bold rounded-md transition-all ${viewFilter === "REELS" ? "bg-indigo-600 text-white shadow-lg" : "text-gray-400 hover:text-white"}`}
                    >
                        REELS
                    </button>
                    <button
                        onClick={() => setViewFilter("STORY")}
                        className={`px-6 py-1.5 text-xs font-bold rounded-md transition-all ${viewFilter === "STORY" ? "bg-indigo-600 text-white shadow-lg" : "text-gray-400 hover:text-white"}`}
                    >
                        STORY
                    </button>
                </div>

                <div className="flex items-center space-x-4">
                    <Button
                        onClick={() => setIsCreateModalOpen(true)}
                        className="bg-green-500 hover:bg-green-600 text-slate-950 font-bold px-4 h-9"
                    >
                        <Plus className="w-4 h-4 mr-2" />
                        NOVA POSTAGEM
                    </Button>
                    <h2 className="text-xl font-bold text-white uppercase tracking-wider bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-purple-400">
                        InstaFeed: {viewFilter}
                    </h2>
                </div>
            </div>

            {filteredPosts.length === 0 ? (
                <div className="text-center py-20 text-muted-foreground bg-white/5 rounded-xl border border-dashed border-white/10">
                    <p>Nenhum conteúdo {viewFilter.toLowerCase()} disponível para este cliente.</p>
                </div>
            ) : (
                <div className="flex flex-col items-center space-y-8">
                    {filteredPosts.map((post) => {
                        const currentIndex = carouselIndices[post.id] || 0;
                        const totalImages = post.images.length;

                        return (
                            <Card key={post.id} className="w-full max-w-[500px] bg-black border-white/10 overflow-hidden shadow-2xl">
                                {/* Header */}
                                <div className="p-3 flex items-center justify-between border-b border-white/5">
                                    <div className="flex items-center space-x-3">
                                        <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-yellow-400 via-red-500 to-purple-600 p-[2px]">
                                            <div className="w-full h-full rounded-full bg-black flex items-center justify-center text-[10px] font-bold text-white">
                                                {client.name.slice(0, 2).toUpperCase()}
                                            </div>
                                        </div>
                                        <div>
                                            <p className="text-sm font-bold text-white leading-none">{client.name}</p>
                                            <p className="text-[10px] text-gray-400 mt-1">
                                                {post.veiculo_gerado === "Sem Veículo" ? "Postagem de Venda" : post.veiculo_gerado}
                                            </p>
                                        </div>
                                    </div>
                                    <Button
                                        onClick={() => handleOpenModal(post)}
                                        size="sm"
                                        disabled={post.veiculo_gerado === "Sem Veículo"}
                                        className={cn(
                                            "h-8 font-bold px-4 transition-all duration-300",
                                            post.veiculo_gerado === "Sem Veículo"
                                                ? "bg-gray-600/50 cursor-not-allowed opacity-50 text-gray-400 border border-white/5"
                                                : "!bg-indigo-600 hover:!bg-indigo-700 !text-white"
                                        )}
                                    >
                                        Agendar
                                    </Button>
                                </div>

                                {/* Image Area */}
                                <div className="relative aspect-square bg-zinc-900 group">
                                    {post.images[currentIndex] ? (
                                        isVideo(post.images[currentIndex].imagem) ? (
                                            <video
                                                src={getProxiedUrl(post.images[currentIndex].imagem)}
                                                className="w-full h-full object-contain"
                                                controls
                                                playsInline
                                            />
                                        ) : (
                                            <img
                                                src={getProxiedUrl(post.images[currentIndex].imagem)}
                                                alt="Post"
                                                className="w-full h-full object-contain"
                                            />
                                        )
                                    ) : (
                                        <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-600 bg-zinc-900/50">
                                            <Plus size={48} className="opacity-20 mb-2" />
                                            <p className="text-sm font-medium opacity-50">Nenhuma imagem adicionada</p>
                                        </div>
                                    )}

                                    {/* Upload Progress Overlay */}
                                    {uploadProgress[post.id] !== undefined && (
                                        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black/80 backdrop-blur-sm">
                                            <Loader2 className="w-8 h-8 animate-spin text-indigo-500 mb-4" />
                                            <div className="w-48 h-1.5 bg-white/10 rounded-full overflow-hidden mb-2">
                                                <div 
                                                    className="h-full bg-indigo-500 transition-all duration-300" 
                                                    style={{ width: `${uploadProgress[post.id]}%` }}
                                                />
                                            </div>
                                            <p className="text-[10px] font-bold text-white uppercase tracking-widest">
                                                Carregando... {uploadProgress[post.id]}%
                                            </p>
                                        </div>
                                    )}

                                    {totalImages > 1 && (
                                        <>
                                            <button
                                                onClick={() => prevImage(post.id, totalImages)}
                                                className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/50 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                                            >
                                                {"<"}
                                            </button>
                                            <button
                                                onClick={() => nextImage(post.id, totalImages)}
                                                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/50 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                                            >
                                                {">"}
                                            </button>
                                        </>
                                    )}

                                    {totalImages > 0 && (
                                        <div className="absolute top-2 right-2 flex space-x-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                            {totalImages > 1 && (
                                                <>
                                                    <button
                                                        onClick={() => moveImage(post.id, currentIndex, currentIndex - 1)}
                                                        disabled={currentIndex === 0}
                                                        className="w-8 h-8 bg-black/70 text-white rounded-full flex items-center justify-center disabled:opacity-30 hover:bg-black/90"
                                                        title="Mover para trás"
                                                    >
                                                        <MoveUp size={14} className="-rotate-90" />
                                                    </button>
                                                    <button
                                                        onClick={() => moveImage(post.id, currentIndex, currentIndex + 1)}
                                                        disabled={currentIndex === totalImages - 1}
                                                        className="w-8 h-8 bg-black/70 text-white rounded-full flex items-center justify-center disabled:opacity-30 hover:bg-black/90"
                                                        title="Mover para frente"
                                                    >
                                                        <MoveDown size={14} className="-rotate-90" />
                                                    </button>
                                                </>
                                            )}
                                            <button
                                                onClick={() => removeImageFromPost(post.id, currentIndex)}
                                                className="w-8 h-8 bg-red-500/80 text-white rounded-full flex items-center justify-center hover:bg-red-500"
                                                title="Remover item"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    )}

                                    {/* Add Image Button */}
                                    {((post.postType === "CARROSSEL") || (post.images.length === 0) || (post.postType === "REELS" && post.images.length < 2)) && (
                                        <div className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex gap-2">
                                            {(post.formato === "REELS" || post.formato === "VENDIDO REELS") && (
                                                <>
                                                    {post.images.some(img => isVideo(img.imagem)) ? (
                                                        <button 
                                                            onClick={() => {
                                                                setCoverPickerPost(post);
                                                                setIsCoverPickerOpen(true);
                                                            }}
                                                            className="h-10 px-4 bg-purple-600 text-white rounded-full flex items-center justify-center shadow-lg hover:bg-purple-700 font-bold text-xs"
                                                        >
                                                            CAPA REELS
                                                        </button>
                                                    ) : (
                                                        <label className="cursor-pointer">
                                                            <div className="h-10 px-4 bg-indigo-600 text-white rounded-full flex items-center justify-center shadow-lg hover:bg-indigo-700 font-bold text-xs">
                                                                SÓ VÍDEO
                                                            </div>
                                                            <input
                                                                type="file"
                                                                className="hidden"
                                                                accept="video/*"
                                                                onChange={(e) => {
                                                                    const file = e.target.files?.[0];
                                                                    if (file) handleUploadFile(post.id, file);
                                                                }}
                                                            />
                                                        </label>
                                                    )}
                                                </>
                                            )}
                                            <label className="cursor-pointer">
                                                <div className="w-10 h-10 bg-indigo-600 text-white rounded-full flex items-center justify-center shadow-lg hover:bg-indigo-700 font-bold">
                                                    <Plus size={20} />
                                                </div>
                                                <input
                                                    type="file"
                                                    className="hidden"
                                                    accept={post.postType === "CARROSSEL" ? "image/*" : "image/*,video/*"}
                                                    multiple={post.postType === "CARROSSEL"}
                                                    onChange={(e) => handleAddImage(post.id, e.target.files)}
                                                />
                                            </label>
                                        </div>
                                    )}

                                    {/* Indicator */}
                                    {totalImages > 1 && (
                                        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex space-x-1.5">
                                            {post.images.map((_, idx) => (
                                                <div
                                                    key={idx}
                                                    className={`w-1.5 h-1.5 rounded-full transition-all ${idx === currentIndex ? "bg-white scale-125" : "bg-white/30"}`}
                                                />
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Caption Area */}
                                <div className="p-4 space-y-3">
                                    <div className="flex items-center space-x-4 text-white">
                                        <div className="font-bold flex-1">
                                            {totalImages > 0 ? currentIndex + 1 : 0} / {totalImages} Imagem(ns)
                                        </div>
                                        <div className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">
                                            {format(new Date(post.created_at), "dd MMM yyyy", { locale: ptBR })}
                                        </div>
                                    </div>

                                    {/* Vehicle Name input */}
                                    <div className="space-y-1.5 bg-white/5 border border-white/5 rounded-lg p-3">
                                        <div className="flex items-center justify-between">
                                            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                                                Nome do Veículo
                                            </label>
                                            {post.veiculo_gerado === "Sem Veículo" && (
                                                <span className="text-red-400 font-extrabold text-[9px] animate-pulse">
                                                    ⚠️ OBRIGATÓRIO & ÚNICO
                                                </span>
                                            )}
                                        </div>
                                        <div className="relative flex items-center">
                                            <Input
                                                type="text"
                                                defaultValue={post.veiculo_gerado === "Sem Veículo" ? "" : post.veiculo_gerado}
                                                placeholder="Digite o nome do veículo (ex: CRETA 2024)"
                                                onBlur={(e) => handleBlurVehicleName(post, e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === "Enter") {
                                                        (e.target as HTMLInputElement).blur();
                                                    }
                                                }}
                                                className={cn(
                                                    "bg-black/40 border text-sm text-white focus:ring-1 focus:ring-indigo-500 h-9 pr-8",
                                                    post.veiculo_gerado === "Sem Veículo" 
                                                        ? "border-red-500/50 hover:border-red-500 focus:border-red-500" 
                                                        : "border-white/10"
                                                )}
                                            />
                                            {savingVehicle[post.id] && (
                                                <div className="absolute right-2.5">
                                                    <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
                                                </div>
                                            )}
                                        </div>
                                        {vehicleErrors[post.id] && (
                                            <p className="text-red-400 text-[10px] font-bold mt-1">
                                                {vehicleErrors[post.id]}
                                            </p>
                                        )}
                                    </div>

                                    <div className="relative">
                                        <textarea
                                            value={post.caption}
                                            onChange={(e) => updateCaption(post.id, e.target.value)}
                                            placeholder="Escreva uma legenda..."
                                            rows={4}
                                            className="w-full bg-white/5 border border-white/10 rounded-lg text-sm text-gray-200 resize-y focus:ring-1 focus:ring-indigo-500 p-3 min-h-[100px]"
                                        />
                                        {savingCaptions[post.id] && (
                                            <div className="absolute bottom-2 right-2 flex items-center space-x-1.5 px-2 py-1 bg-black/60 backdrop-blur-md rounded-md border border-white/5">
                                                <Loader2 className="w-3 h-3 animate-spin text-white" />
                                                <span className="text-[9px] font-bold text-white uppercase tracking-tighter">Salvando...</span>
                                            </div>
                                        )}
                                    </div>

                                    <div className="pt-2 border-t border-white/5 flex flex-wrap gap-2">
                                        {post.formato === "FEED" ? (
                                            <>
                                                {["ESTATICA", "CARROSSEL", "REELS"].map(type => (
                                                    <button
                                                        key={type}
                                                        onClick={() => updatePostType(post.id, type)}
                                                        className={`px-3 py-1 rounded-full text-[10px] font-bold transition-all ${post.postType === type ? "bg-indigo-600 text-white" : "bg-white/5 text-gray-400 hover:bg-white/10"}`}
                                                    >
                                                        {type}
                                                    </button>
                                                ))}
                                            </>
                                        ) : (
                                            <>
                                                {["IMAGEM", "VIDEO"].map(type => (
                                                    <button
                                                        key={type}
                                                        onClick={() => updatePostType(post.id, type)}
                                                        className={`px-3 py-1 rounded-full text-[10px] font-bold transition-all ${post.postType === type ? "bg-indigo-600 text-white" : "bg-white/5 text-gray-400 hover:bg-white/10"}`}
                                                    >
                                                        {type}
                                                    </button>
                                                ))}
                                            </>
                                        )}
                                    </div>
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}

            {/* Schedule Modal */}
            <Modal
                isOpen={isScheduleModalOpen}
                onClose={() => setIsScheduleModalOpen(false)}
                title="Confirmar Agendamento"
                className="max-w-lg max-h-[90vh]"
            >
                <div className="flex flex-col max-h-[calc(90vh-88px)]">
                    <div className="space-y-3.5 overflow-y-auto pr-1 flex-1 min-h-0">
                        {currentPost && (
                            <div className="bg-white/5 p-3 rounded-lg border border-white/10 flex items-center space-x-3">
                                <div className="w-12 h-12 rounded-md overflow-hidden bg-zinc-800 border border-white/10 shrink-0">
                                    {isVideo(currentPost.images[0].imagem) ? (
                                        <video src={currentPost.images[0].imagem} className="w-full h-full object-cover" />
                                    ) : (
                                        <img src={currentPost.images[0].imagem} className="w-full h-full object-cover" />
                                    )}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-[10px] uppercase tracking-wider text-gray-400 font-semibold">Resumo do Post</p>
                                    <p className="text-white font-bold text-sm truncate">{currentPost.veiculo_gerado}</p>
                                    <p className="text-[11px] text-indigo-400 font-bold">{currentPost.formato} • {currentPost.postType} • {currentPost.images.length} item(ns)</p>
                                </div>
                            </div>
                        )}

                        {/* Seleção de Página / Conta Social */}
                        {socialAccounts.length > 1 ? (
                            <div className="space-y-2 bg-indigo-500/10 border border-indigo-500/30 p-3 rounded-lg">
                                <label className="text-[11px] font-bold uppercase tracking-wider text-indigo-300 block">
                                    Selecione a Página para Publicar *
                                </label>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {socialAccounts.map((acc) => {
                                        const isSelected = selectedAccountId === acc.id;
                                        const hasMissingCreds = !acc.facebookId || !acc.instagramId || !acc.token;
                                        return (
                                            <button
                                                key={acc.id}
                                                type="button"
                                                onClick={() => setSelectedAccountId(acc.id)}
                                                className={cn(
                                                    "w-full text-left p-2.5 rounded-md border transition-all flex flex-col justify-between gap-1",
                                                    isSelected
                                                        ? "bg-indigo-600/30 border-indigo-400 text-white shadow-sm ring-1 ring-indigo-400/50"
                                                        : "bg-black/30 border-white/10 text-gray-300 hover:border-indigo-500/50 hover:bg-black/50"
                                                )}
                                            >
                                                <div className="flex items-center justify-between gap-1.5 w-full">
                                                    <p className="text-xs font-bold truncate">{acc.nome}</p>
                                                    {hasMissingCreds ? (
                                                        <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-red-500/20 text-red-300 border border-red-500/30 shrink-0">
                                                            Incompleta
                                                        </span>
                                                    ) : isSelected ? (
                                                        <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-indigo-500 text-white shrink-0">
                                                            OK
                                                        </span>
                                                    ) : null}
                                                </div>
                                                <p className="text-[10px] text-gray-400 font-mono truncate">
                                                    FB: {acc.facebookId || "—"}
                                                </p>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        ) : socialAccounts.length === 1 ? (
                            <div className="bg-white/5 border border-white/10 px-3 py-2 rounded-lg flex items-center justify-between text-xs">
                                <span className="text-gray-400">Página:</span>
                                <span className="text-indigo-300 font-semibold truncate ml-2">{socialAccounts[0].nome}</span>
                            </div>
                        ) : null}

                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <label className="text-xs font-medium text-gray-300">Data</label>
                                <Input
                                    type="date"
                                    value={scheduleDate}
                                    onChange={(e) => setScheduleDate(e.target.value)}
                                    className="bg-black/20 h-9 text-sm"
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="text-xs font-medium text-gray-300">Horário</label>
                                <Input
                                    type="time"
                                    value={scheduleTime}
                                    onChange={(e) => setScheduleTime(e.target.value)}
                                    className="bg-black/20 h-9 text-sm"
                                />
                            </div>
                        </div>

                        {/* Conflict Warnings */}
                        {conflicts.length > 0 && (
                            <div className="bg-red-500/10 border border-red-500/50 p-3 rounded-lg space-y-1.5">
                                <p className="text-red-400 text-xs font-bold uppercase tracking-wider flex items-center">
                                    <Clock className="w-3 h-3 mr-1.5" />
                                    Conflito de Horário Detectado
                                </p>
                                {conflicts.map((conflict, idx) => (
                                    <p key={idx} className="text-gray-300 text-[11px] leading-relaxed">
                                        {conflict.reason}
                                    </p>
                                ))}
                                <p className="text-red-400/80 text-[10px] italic">
                                    Para evitar bloqueios da Meta, escolha um horário com maior intervalo.
                                </p>
                            </div>
                        )}

                        {/* Delay Info + Grupo Info compactos */}
                        <div className="bg-indigo-500/5 border border-indigo-500/20 p-3 rounded-lg space-y-2">
                            <div className="flex items-center justify-between text-[11px]">
                                <span className="text-indigo-400 font-bold uppercase tracking-wider text-[10px]">Intervalos Recomendados</span>
                                <span className="text-gray-300 font-semibold">
                                    Divisão: <strong className="text-indigo-400">Grupo {(client as any).divisao_developrs || "Sem Grupo"}</strong>
                                </span>
                            </div>
                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-gray-400">
                                {Object.entries(POST_TYPE_CONFIG).filter(([key]) => ["CARROSSEL", "REELS", "ESTATICA"].includes(key)).map(([key, cfg]) => (
                                    <span key={key}>
                                        {cfg.label}: <strong className="text-indigo-300">{cfg.delay} min</strong>
                                    </span>
                                ))}
                            </div>
                            <p className="text-[10px] text-gray-400/90 leading-snug pt-1 border-t border-white/5">
                                Clientes do mesmo grupo compartilham a fila de postagens (respeite o intervalo acima).
                            </p>
                        </div>
                    </div>

                    <div className="shrink-0 flex justify-end pt-3 mt-3 border-t border-white/10 space-x-2.5">
                        <Button variant="ghost" size="sm" onClick={() => setIsScheduleModalOpen(false)}>Cancelar</Button>
                        <Button
                            onClick={() => handleSchedule(true)}
                            disabled={isScheduling}
                            size="sm"
                            className="!bg-indigo-600 hover:!bg-indigo-700 !text-white font-bold"
                        >
                            {isScheduling ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                            Enviar Agora
                        </Button>
                        <Button
                            onClick={() => handleSchedule(false)}
                            disabled={isScheduling}
                            size="sm"
                            className="!bg-green-400 hover:!bg-green-500 !text-slate-950 font-bold"
                        >
                            {isScheduling ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CalendarIcon className="w-4 h-4 mr-2" />}
                            Agendar
                        </Button>
                    </div>
                </div>
            </Modal >

            {/* Create Post Modal */}
            <Modal
                isOpen={isCreateModalOpen}
                onClose={() => setIsCreateModalOpen(false)}
                title="Nova Postagem Manual"
                className="max-w-md"
            >
                <div className="space-y-6">
                    <div className="space-y-4">
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-gray-300 uppercase text-[10px] tracking-wider">Veículo / Título</label>
                            <Input
                                placeholder="Ex: CRETA 2024"
                                value={newPostVehicle}
                                onChange={(e) => setNewPostVehicle(e.target.value)}
                                className="bg-white/5 border-white/10"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-gray-300 uppercase text-[10px] tracking-wider">Formato</label>
                                <div className="flex bg-white/5 p-1 rounded-md border border-white/10">
                                    <button
                                        onClick={() => {
                                            setNewPostFormat("FEED");
                                            setNewPostType("ESTATICA");
                                        }}
                                        className={`flex-1 py-1.5 text-[10px] font-bold rounded transition-all ${newPostFormat === "FEED" ? "bg-indigo-600 text-white shadow-lg" : "text-gray-400 hover:text-white"}`}
                                    >
                                        FEED
                                    </button>
                                    <button
                                        onClick={() => {
                                            setNewPostFormat("REELS");
                                            setNewPostType("REELS");
                                        }}
                                        className={`flex-1 py-1.5 text-[10px] font-bold rounded transition-all ${newPostFormat === "REELS" ? "bg-indigo-600 text-white shadow-lg" : "text-gray-400 hover:text-white"}`}
                                    >
                                        REELS
                                    </button>
                                    <button
                                        onClick={() => {
                                            setNewPostFormat("STORY");
                                            setNewPostType("IMAGEM");
                                        }}
                                        className={`flex-1 py-1.5 text-[10px] font-bold rounded transition-all ${newPostFormat === "STORY" ? "bg-indigo-600 text-white shadow-lg" : "text-gray-400 hover:text-white"}`}
                                    >
                                        STORY
                                    </button>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-gray-300 uppercase text-[10px] tracking-wider">Tipo</label>
                                <select
                                    value={newPostType}
                                    onChange={(e) => setNewPostType(e.target.value)}
                                    className="w-full bg-white/5 border border-white/10 rounded-md h-9 px-3 text-[10px] font-bold text-white focus:ring-1 focus:ring-indigo-500 outline-none appearance-none"
                                >
                                    {newPostFormat === "REELS" ? (
                                        <option value="REELS" className="bg-[#1a1a1a]">VÍDEO</option>
                                    ) : newPostFormat === "FEED" ? (
                                        <>
                                            <option value="ESTATICA" className="bg-[#1a1a1a]">ESTÁTICA</option>
                                            <option value="CARROSSEL" className="bg-[#1a1a1a]">CARROSSEL</option>
                                        </>
                                    ) : (
                                        <option value="IMAGEM" className="bg-[#1a1a1a]">IMAGEM</option>
                                    )}
                                </select>
                            </div>
                        </div>
                    </div>

                    <div className="flex justify-end pt-4 space-x-3">
                        <Button variant="ghost" onClick={() => setIsCreateModalOpen(false)}>Cancelar</Button>
                        <Button
                            onClick={handleCreateManualPost}
                            disabled={!newPostVehicle}
                            className="bg-green-500 hover:bg-green-600 text-slate-950 font-bold"
                        >
                            Criar Rascunho
                        </Button>
                    </div>
                </div>
            </Modal>

            <ImageEditor
                isOpen={isEditorOpen}
                onClose={() => {
                    setIsEditorOpen(false);
                    setEditQueue([]);
                    setActivePostId(null);
                }}
                imageUrl={currentEditBase64}
                onSave={handleSaveEditedImage}
                isSaving={isScheduling}
            />

            {/* Cover Picker Modal */}
            {coverPickerPost && (
                <CoverPickerModal
                    isOpen={isCoverPickerOpen}
                    onClose={() => {
                        setIsCoverPickerOpen(false);
                        setCoverPickerPost(null);
                    }}
                    videoUrl={coverPickerPost.images.find(img => isVideo(img.imagem))?.imagem || ""}
                    onSelect={(image) => handleSelectCover(coverPickerPost.id, image)}
                />
            )}
        </div>
    );
}
