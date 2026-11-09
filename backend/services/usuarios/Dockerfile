# syntax=docker/dockerfile:1.7
# Etapa 1: compila com Maven (não precisa de Maven instalado na máquina)
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
COPY src ./src
RUN --mount=type=cache,id=m2,target=/root/.m2 mvn -B -q package -DskipTests -Dmaven.artifact.threads=10

# Etapa 2: imagem final só com o JRE e o jar
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=build /app/target/app.jar app.jar
EXPOSE 8081
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]
