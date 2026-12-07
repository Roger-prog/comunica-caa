import { memo, useState } from "react";
import { Heart, HandHelping, MapPin, GlassWater, Milk, Apple, CupSoda, Coffee, Utensils, Home, School, Bus, Hospital, Smile, Frown, Gamepad2, Music, Dog, Sun, Moon, BookOpen, Shirt, Clock, ImageOff, HeartPulse, Bath, Baby, Users, Dumbbell, Palette, Car, ShoppingBag, Bed, HelpCircle, Footprints, Eye, Hand, MessageCircle, CircleQuestionMark, type LucideIcon } from "lucide-react";
import type { Pictogram } from "../data/pictograms";
import type { BoardSettings } from "../lib/patientBoardModel";
import { PatientPhoto } from "./PatientPhoto";

export const PictogramPicture = memo(function PictogramPicture({
  item, size = "regular", compact = false, big = false, plain = false,
}: {
  item: Pictogram; size?: BoardSettings["imageSize"]; compact?: boolean;
  /** Figuras maiores, para a prancha visual usada por crianças pequenas. */
  big?: boolean;
  /** Sem fundo colorido atrás da figura. */
  plain?: boolean;
}) {
  const [failedUrl, setFailedUrl] = useState("");
  const fallback = <ImageOff size={20} className="text-stone-500" />;
  const pictureSize = compact ? "size-8" : big ? {
    small: "size-16", regular: "size-20 sm:size-24", large: "size-24 sm:size-32",
  }[size] : {
    small: "size-12", regular: "size-16 sm:size-20", large: "size-20 sm:size-24",
  }[size];
  if (!item.imagePath && !item.imageUrl && !item.symbol) {
    const semanticIcons: Partial<Record<string, LucideIcon>> = {
      Gosto: Heart, Não: HandHelping, NãoGostaria: HandHelping, Preciso: HandHelping, Ajuda: HelpCircle,
      Estou: MapPin, Tenho: Hand, Vou: Footprints, Ver: Eye, Ouvir: Music, Conversar: MessageCircle,
      Água: GlassWater, Leite: Milk, Maçã: Apple, Suco: CupSoda, Chá: Coffee, Café: Coffee, Comer: Utensils,
      Casa: Home, Escola: School, Ônibus: Bus, Hospital, Feliz: Smile, Triste: Frown,
      Jogos: Gamepad2, Música: Music, Cachorro: Dog, Sol: Sun, Noite: Moon, Livro: BookOpen,
      Roupa: Shirt, Tempo: Clock, Saúde: HeartPulse, Banho: Bath, Bebê: Baby, Pessoas: Users,
      Esportes: Dumbbell, Cores: Palette, Carro: Car, Compras: ShoppingBag, Dormir: Bed,
    };
    const categoryIcons: Partial<Record<string, LucideIcon>> = {
      Animais: Dog, Pessoas: Users, Lugares: Home, Escola: School,
      Brinquedos: Gamepad2, Esportes: Dumbbell, Música: Music, Saúde: HeartPulse,
      Higiene: Bath, Sentimentos: Smile, Tempo: Clock,
    };
    const Icon = semanticIcons[item.label] ?? categoryIcons[item.category] ?? CircleQuestionMark;
    return <span aria-hidden="true" className={pictureSize + " flex items-center justify-center"}>
      <Icon size="75%" strokeWidth={1.7} color="#152C43" fill={item.label === "Gosto" ? "#F7B7A8" : "none"} />
    </span>;
  }
  return (
    <span
      aria-hidden="true"
      className={pictureSize + " flex max-w-full shrink-0 items-center justify-center overflow-hidden rounded-xl text-3xl"}
      style={plain ? undefined : { backgroundColor: item.color }}
    >
      {item.imagePath ? (
        <PatientPhoto path={item.imagePath} alt="" className="size-full object-contain" fallback={fallback} />
      ) : item.imageUrl && failedUrl !== item.imageUrl ? (
        <img src={item.imageUrl} alt="" loading="lazy" decoding="async"
          referrerPolicy="no-referrer" className="size-full object-contain"
          onError={() => setFailedUrl(item.imageUrl!)} />
      ) : item.symbol ? <span>{item.symbol}</span> : fallback}
    </span>
  );
});
