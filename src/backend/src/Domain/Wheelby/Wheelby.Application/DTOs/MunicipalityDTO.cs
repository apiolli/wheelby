namespace Wheelby.Application.DTOs;

// RF-CAT-06: un municipio del catálogo (GET /cities). Name es el nombre oficial que se guarda.
public sealed record MunicipalityDTO(string Name, string Province);
